/*
 *   Copyright (c) 2026 妙码学院 @Heyi
 *   All rights reserved.
 *   妙码学院官方出品，作者 @Heyi，供学员学习使用，可用作练习，可用作美化简历，不可开源。
 */

import type { WorkflowDefinition, WorkflowNode } from '../types'

/**
 * 执行图构建器
 * 负责拓扑排序和分支选择
 */
export class GraphBuilder {
    private workflow: WorkflowDefinition
    private adjacencyList: Map<string, string[]>
    private reverseAdjacencyList: Map<string, string[]>
    private inDegree: Map<string, number>
    private excludedNodes: Set<string>

    constructor(workflow: WorkflowDefinition) {
        this.workflow = workflow
        this.adjacencyList = new Map()
        this.reverseAdjacencyList = new Map()
        this.inDegree = new Map()
        this.excludedNodes = new Set()

        this.buildGraph()
    }

    /**
     * 构建图结构
     */
    private buildGraph(): void {
        // 初始化
        for (const node of this.workflow.nodes) {
            this.adjacencyList.set(node.id, [])
            this.reverseAdjacencyList.set(node.id, [])
            this.inDegree.set(node.id, 0)
        }

        // 添加边
        for (const edge of this.workflow.edges) {
            // 1. 正常边：A -> B，用于正向遍历，找到它的下游节点
            const targets = this.adjacencyList.get(edge.source) || []
            targets.push(edge.target)
            this.adjacencyList.set(edge.source, targets)

            // 2. 反向边：B -> A，用于回溯，找到它的上游节点
            const sources = this.reverseAdjacencyList.get(edge.target) || []
            sources.push(edge.source)
            this.reverseAdjacencyList.set(edge.target, sources)

            const degree = this.inDegree.get(edge.target) || 0
            this.inDegree.set(edge.target, degree + 1)
        }
    }

    /**
     * 获取执行顺序（拓扑排序）
     */
    getExecutionOrder(): WorkflowNode[] {
        // 最终执行的流水线
        const result: WorkflowNode[] = []
        // 访问记录：防止死循环（虽然有环检测，但这是拓扑排序的标准做法）
        const visited = new Set<string>()
        // 待办队列：当前所有可以立即执行的任务
        const queue: string[] = []

        // 创建入度副本
        const inDegreeCopy = new Map(this.inDegree)

        // 找到所有入度为0的节点（起始节点）
        for (const [nodeId, degree] of inDegreeCopy) {
            // 1. 入度为0，说明不依赖任何节点，可以直接开始
            // 2. !excludedNodes：说明它没有被条件分支给排除掉
            if (degree === 0 && !this.excludedNodes.has(nodeId)) {
                queue.push(nodeId)
            }
        }

        while (queue.length > 0) {
            const nodeId = queue.shift()!

            if (visited.has(nodeId) || this.excludedNodes.has(nodeId)) {
                continue
            }

            visited.add(nodeId)

            // 正式加入到“流水线”名单中
            const node = this.workflow.nodes.find(n => n.id === nodeId)
            if (node) {
                result.push(node)
            }

            // 更新后继节点的入度
            // 找到当前节点的下游：例如：[llm, condition]
            const successors = this.adjacencyList.get(nodeId) || []
            for (const successor of successors) {
                if (this.excludedNodes.has(successor)) continue

                // llm节点依赖start节点，但start节点已经进入 result 了
                // 所以 llm 的依赖数（入度）减 1
                const degree = inDegreeCopy.get(successor)! - 1
                inDegreeCopy.set(successor, degree)

                // 如果 llm 的依赖数变为 0，说明 llm 的所有前置任务都搞定了！
                // llm 也可以进队列了
                if (degree === 0) {
                    queue.push(successor)
                }
            }
        }

        return result
    }

    /**
     * 选择分支（用于条件节点）
     * 排除未选中分支的所有后续节点
     *
     * 假设工作流：
     * Start -> Condition
     * Condition -> A
     * Condition -> B
     * A -> End
     * B -> End
     *
     */
    selectBranch(conditionNodeId: string, selectedBranchId: string): void {
        const edges = this.workflow.edges.filter(e => e.source === conditionNodeId)

        for (const edge of edges) {
            // 如果不是选中的分支，排除该分支的所有后续节点
            if (edge.sourceHandle !== selectedBranchId) {
                // edge.target -> B节点
                this.excludeSubtree(edge.target)
            }
        }
    }

    /**
     * 排除子树（递归）
     * 如果后继节点还有其他活着的上游节点（即汇合点），则不能排除该后继节点。
     */
    private excludeSubtree(nodeId: string): void {
        // 如果已经排除过，直接返回，避免重复处理
        if (this.excludedNodes.has(nodeId)) return

        // B节点加入排除队列
        this.excludedNodes.add(nodeId)

        // 检查B节点的所有下游节点（End）
        const successors = this.adjacencyList.get(nodeId) || []
        for (const successor of successors) {
            // 检查End节点的所有上游节点（A、B）
            const predecessors = this.reverseAdjacencyList.get(successor) || []
            // B刚刚被加入排除队列，A没有被加入，所以End节点还有活着的上游节点，End不会被递归排除
            const hasActiveInEdge = predecessors.some(p => !this.excludedNodes.has(p))

            if (!hasActiveInEdge) {
                this.excludeSubtree(successor)
            }
        }
    }

    /**
     * 获取上游节点
     */
    getUpstreamNodes(nodeId: string): string[] {
        return this.reverseAdjacencyList.get(nodeId) || []
    }

    /**
     * 获取所有上游节点（递归）
     */
    getAllUpstreamNodes(nodeId: string): string[] {
        const result = new Set<string>()
        const visited = new Set<string>()

        const dfs = (id: string) => {
            if (visited.has(id)) return
            visited.add(id)

            const predecessors = this.reverseAdjacencyList.get(id) || []
            for (const pred of predecessors) {
                result.add(pred)
                dfs(pred)
            }
        }

        dfs(nodeId)
        return Array.from(result)
    }

    /**
     * 检查是否有环
     */
    hasCycle(): boolean {
        // 1. 全局访问记录：防止重复计算
        // 只要进过这个set，下次遇到直接跳过
        const visited = new Set<string>()
        // 2. 当前路径记录：防止成环
        //
        const inStack = new Set<string>()

        const dfs = (nodeId: string): boolean => {
            // 如果当前节点在栈中，说明成环了
            if (inStack.has(nodeId)) return true
            // 如果当前节点访问过，那就不用再查
            if (visited.has(nodeId)) return false

            // 进栈登记：我开始被访问了，正在处理我的子孙节点
            visited.add(nodeId)
            inStack.add(nodeId)

            // 找邻居节点
            const successors = this.adjacencyList.get(nodeId) || []
            for (const successor of successors) {
                // 只要有一个邻居节点发现环，整条路就都不干净了，直接上报 true
                if (dfs(successor)) return true
            }

            // 没有邻居了，
            inStack.delete(nodeId)
            return false
        }

        for (const node of this.workflow.nodes) {
            if (!visited.has(node.id)) {
                if (dfs(node.id)) return true
            }
        }

        return false
    }
}

/**
 * 创建图构建器实例
 */
export function createGraphBuilder(workflow: WorkflowDefinition): GraphBuilder {
    return new GraphBuilder(workflow)
}

// 一表一队一结果，先找0入度，循环削边减1，归0入队
/**
 * 一表：邻接表，存 A -> B
 * 一队：队列，存这就能做的任务
 * 一结果：结果数组，存做完的任务
 *
 * 先找0入度：谁没依赖，谁先得救
 *
 * 循环削边减1：每做完一个，下游的锁就解开一把
 *
 * 归0入队：锁全解开了，下游也得救了
 */

function findOrder(n: number, prerequisites: number[][]): number[] {
    // 1. 一表一队一结果
    const graph = new Map<number, number[]>()
    const inDegree = new Array(n).fill(0)
    const result: number[] = []

    // 初始化图和入度
    for (const [to, from] of prerequisites) {
        if (!graph.has(from)) graph.set(from, [])
        graph.get(from)!.push(to)
        inDegree[to]++
    }

    // 2. 先找0入度
    const queue: number[] = []
    for (let i = 0; i < n; i++) {
        if (inDegree[i] === 0) queue.push(i)
    }

    // 3. 循环削边减1，归0入队
    while (queue.length > 0) {
        // 1. 拿出一个“没锁”的任务，立刻做完它！
        const current = queue.shift()!
        result.push(current)

        // 2. 查表：做完这个任务，能帮谁解开封印？(拿到谁的钥匙？)
        // graph.get(current) 就像是任务说明书上的“奖励列表”
        const neighbors = graph.get(current) || []

        // 3. 遍历每一个邻居，去帮他们开锁
        for (const next of neighbors) {
            // 关键动作：帮邻居剪断一根依赖线（或者说开一把锁）
            inDegree[next]--

            // 4. 关键判断：如果锁全开完了（减到0了）
            // 说明这个邻居也自由了！快把它加入待办队列
            if (inDegree[next] === 0) {
                queue.push(next)
            }
        }
    }

    // 最后检查：如果你做完的任务数量 < 总数，说明有死锁（环），剩下的任务永远解不开锁
    return result.length === n ? result : []
}
