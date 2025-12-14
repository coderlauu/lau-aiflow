/*
 *   Copyright (c) 2026 妙码学院 @Heyi
 *   All rights reserved.
 *   妙码学院官方出品，作者 @Heyi，供学员学习使用，可用作练习，可用作美化简历，不可开源。
 */

import { NextRequest, NextResponse } from 'next/server'

import { apiError, ErrorCode } from '@/lib/api-response'
import { getCurrentUserId } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

/**
 * 获取应用发布状态 API
 * GET /api/apps/[id]/publish
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id: appId } = await params
        const userId = await getCurrentUserId()

        if (!userId) {
            return apiError(ErrorCode.UNAUTHORIZED, '请先登录')
        }

        const app = await prisma.app.findFirst({
            where: {
                id: appId,
                userId,
                isDeleted: false,
            },
            select: {
                id: true,
                isPublished: true,
                publishedAt: true,
                publishedWorkflowId: true,
            },
        })

        if (!app) {
            return apiError(ErrorCode.APP_NOT_FOUND, '应用不存在')
        }

        return NextResponse.json({
            success: true,
            data: app,
        })
    } catch (error) {
        // eslint-disable-next-line no-console
        console.error('获取发布状态失败:', error)
        return apiError(ErrorCode.INTERNAL_SERVER_ERROR, error instanceof Error ? error.message : '获取发布状态失败')
    }
}

/**
 * 发布应用 API
 * POST /api/apps/[id]/publish
 *
 * 验证权限后，锁定当前工作流版本，将应用标记为已发布
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id: appId } = await params
        const userId = await getCurrentUserId()

        if (!userId) {
            return apiError(ErrorCode.UNAUTHORIZED, '请先登录')
        }

        // 1. 验证应用存在性和权限，同时获取当前发布状态
        const app = await prisma.app.findFirst({
            where: {
                id: appId,
                userId,
                isDeleted: false,
            },
            select: {
                id: true,
                name: true,
                isPublished: true,
                publishedWorkflowId: true,
            },
        })

        if (!app) {
            return apiError(ErrorCode.APP_NOT_FOUND, '应用不存在')
        }

        // 2. 获取最新工作流
        const workflow = await prisma.workflow.findFirst({
            where: {
                appId,
            },
            orderBy: {
                updatedAt: 'desc',
            },
        })

        // 3. 验证工作流有效
        if (!workflow) {
            return apiError(ErrorCode.INVALID_WORKFLOW, '工作流为空，无法发布。请先编排工作流')
        }

        const workflowNodes = workflow.nodes as Array<{ id: string; type: string }>
        if (workflowNodes.length === 0) {
            return apiError(ErrorCode.INVALID_WORKFLOW, '工作流为空，无法发布。请先添加节点')
        }

        // 3. 验证工作流必须有开始节点和结束节点
        const nodeTypes = workflowNodes.map(n => n.type)
        if (!nodeTypes.includes('start')) {
            return apiError(ErrorCode.INVALID_WORKFLOW, '工作流缺少开始节点，无法发布')
        }
        if (!nodeTypes.includes('end')) {
            return apiError(ErrorCode.INVALID_WORKFLOW, '工作流缺少结束节点，无法发布')
        }

        // 4. 检查是否是更新发布
        const isUpdate = app.isPublished

        // 5. 更新应用发布状态
        await prisma.app.update({
            where: { id: appId },
            data: {
                isPublished: true,
                publishedWorkflowId: workflow.id,
                publishedAt: new Date(),
            },
        })

        return NextResponse.json({
            success: true,
            data: {
                isUpdate,
                message: isUpdate ? '应用已更新发布！' : '应用发布成功！',
            },
        })
    } catch (error) {
        // eslint-disable-next-line no-console
        console.error('发布应用失败:', error)
        return apiError(ErrorCode.INTERNAL_SERVER_ERROR, error instanceof Error ? error.message : '发布失败')
    }
}
