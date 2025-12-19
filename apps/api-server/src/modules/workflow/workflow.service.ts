/*
 *   Copyright (c) 2026 妙码学院 @Heyi
 *   All rights reserved.
 *   妙码学院官方出品，作者 @Heyi，供学员学习使用，可用作练习，可用作美化简历，不可开源。
 */

import { createWorkflowEngine, type ExecutionLogEntry, type WorkflowDefinition } from '@miaoma-aiflow/ai-engine'
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'crypto'

import { PrismaService } from '../../prisma/prisma.service'
import type { RunWorkflowDto, WorkflowExecutionResultDto } from './dto/run-workflow.dto'

// SSE 事件类型
export interface SSEEvent {
    type: 'node:start' | 'node:end' | 'log' | 'complete' | 'error'
    data: unknown
}

// SSE 回调函数类型
export type SSECallback = (event: SSEEvent) => void

@Injectable()
export class WorkflowService {
    private readonly logger = new Logger(WorkflowService.name)

    constructor(private readonly prisma: PrismaService) {}

    /**
     * 执行工作流（同步模式）
     */
    async runWorkflow(appId: string, publishedWorkflowId: string | null, dto: RunWorkflowDto): Promise<WorkflowExecutionResultDto> {
        // 获取发布的工作流
        if (!publishedWorkflowId) {
            throw new BadRequestException({
                code: 'WORKFLOW_NOT_FOUND',
                message: '应用未配置工作流',
            })
        }

        const workflow = await this.prisma.workflow.findUnique({
            where: { id: publishedWorkflowId },
            include: {
                app: {
                    select: { name: true },
                },
            },
        })

        if (!workflow) {
            throw new NotFoundException({
                code: 'WORKFLOW_NOT_FOUND',
                message: '工作流不存在',
            })
        }

        // 生成执行 ID
        const executionId = `exec_${randomUUID().replace(/-/g, '').slice(0, 16)}`
        const startTime = Date.now()

        // 创建执行记录
        const execution = await this.prisma.workflowExecution.create({
            data: {
                executionId,
                appId,
                inputs: dto.inputs as object,
                status: 'RUNNING',
            },
        })

        try {
            this.logger.log(`Starting workflow execution: ${executionId}`)

            // 创建工作流引擎
            const engine = createWorkflowEngine({
                ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
                verbose: process.env.NODE_ENV === 'development',
            })

            // 构建工作流定义
            const workflowDefinition: WorkflowDefinition = {
                id: workflow.id,
                name: workflow.name,
                nodes: workflow.nodes as unknown as WorkflowDefinition['nodes'],
                edges: workflow.edges as unknown as WorkflowDefinition['edges'],
            }

            // 执行工作流
            const result = await engine.execute(workflowDefinition, dto.inputs)

            const duration = Date.now() - startTime

            // 更新执行记录
            await this.prisma.workflowExecution.update({
                where: { id: execution.id },
                data: {
                    status: result.success ? 'SUCCESS' : 'ERROR',
                    outputs: result.outputs as object,
                    error: result.error?.message,
                    duration,
                    nodeTraces: result.logs as object,
                    completedAt: new Date(),
                },
            })

            return {
                executionId,
                status: result.success ? 'SUCCESS' : 'ERROR',
                outputs: result.outputs,
                error: result.error?.message,
                duration,
                totalTokens: 0, // TODO: 从日志中统计 token
            }
        } catch (error) {
            const duration = Date.now() - startTime
            const errorMessage = error instanceof Error ? error.message : '执行失败'

            // 更新执行记录
            await this.prisma.workflowExecution.update({
                where: { id: execution.id },
                data: {
                    status: 'ERROR',
                    error: errorMessage,
                    duration,
                    completedAt: new Date(),
                },
            })

            this.logger.error(`Workflow execution failed: ${executionId}`, error)

            return {
                executionId,
                status: 'ERROR',
                error: errorMessage,
                duration,
            }
        }
    }

    /**
     * 执行工作流（流式模式，支持 SSE）
     */
    async runWorkflowStream(appId: string, publishedWorkflowId: string | null, dto: RunWorkflowDto, onEvent: SSECallback): Promise<void> {
        // 获取发布的工作流
        if (!publishedWorkflowId) {
            onEvent({
                type: 'error',
                data: { code: 'WORKFLOW_NOT_FOUND', message: '应用未配置工作流' },
            })
            return
        }

        const workflow = await this.prisma.workflow.findUnique({
            where: { id: publishedWorkflowId },
        })

        if (!workflow) {
            onEvent({
                type: 'error',
                data: { code: 'WORKFLOW_NOT_FOUND', message: '工作流不存在' },
            })
            return
        }

        // 生成执行 ID
        const executionId = `exec_${randomUUID().replace(/-/g, '').slice(0, 16)}`
        const startTime = Date.now()

        // 创建执行记录
        const execution = await this.prisma.workflowExecution.create({
            data: {
                executionId,
                appId,
                inputs: dto.inputs as object,
                status: 'RUNNING',
            },
        })

        try {
            this.logger.log(`Starting workflow stream execution: ${executionId}`)

            // 创建工作流引擎
            const engine = createWorkflowEngine({
                ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
                verbose: true,
            })

            // 构建工作流定义
            const workflowDefinition: WorkflowDefinition = {
                id: workflow.id,
                name: workflow.name,
                nodes: workflow.nodes as unknown as WorkflowDefinition['nodes'],
                edges: workflow.edges as unknown as WorkflowDefinition['edges'],
            }

            // 执行工作流（带实时回调）
            const result = await engine.execute(workflowDefinition, dto.inputs, {
                onNodeStart: (nodeId, nodeType, nodeName) => {
                    onEvent({
                        type: 'node:start',
                        data: { nodeId, nodeType, nodeName, executionId },
                    })
                },
                onNodeEnd: (nodeId, nodeResult) => {
                    onEvent({
                        type: 'node:end',
                        data: {
                            nodeId,
                            success: nodeResult.success,
                            outputs: nodeResult.outputs,
                            duration: nodeResult.duration,
                            executionId,
                        },
                    })
                },
                onLog: (entry: ExecutionLogEntry) => {
                    onEvent({
                        type: 'log',
                        data: {
                            timestamp: entry.timestamp,
                            level: entry.level,
                            phase: entry.phase,
                            message: entry.message,
                            nodeId: entry.nodeId,
                            executionId,
                        },
                    })
                },
            })

            const duration = Date.now() - startTime

            // 更新执行记录
            await this.prisma.workflowExecution.update({
                where: { id: execution.id },
                data: {
                    status: result.success ? 'SUCCESS' : 'ERROR',
                    outputs: result.outputs as object,
                    error: result.error?.message,
                    duration,
                    nodeTraces: result.logs as object,
                    completedAt: new Date(),
                },
            })

            // 发送完成事件
            onEvent({
                type: 'complete',
                data: {
                    executionId,
                    status: result.success ? 'SUCCESS' : 'ERROR',
                    outputs: result.outputs,
                    error: result.error?.message,
                    duration,
                },
            })
        } catch (error) {
            const duration = Date.now() - startTime
            const errorMessage = error instanceof Error ? error.message : '执行失败'

            // 更新执行记录
            await this.prisma.workflowExecution.update({
                where: { id: execution.id },
                data: {
                    status: 'ERROR',
                    error: errorMessage,
                    duration,
                    completedAt: new Date(),
                },
            })

            this.logger.error(`Workflow stream execution failed: ${executionId}`, error)

            // 发送错误事件
            onEvent({
                type: 'error',
                data: {
                    executionId,
                    code: 'EXECUTION_ERROR',
                    message: errorMessage,
                    duration,
                },
            })
        }
    }
}
