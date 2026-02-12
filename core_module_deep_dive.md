# AI Engine Core 模块深度学习指南

> 深入剖析 `packages/ai-engine/src/core` 目录下的核心实现

---

## 📋 目录

1. [模块概览](#模块概览)
2. [WorkflowEngine - 工作流引擎](#workflowengine---工作流引擎)
3. [ExecutionContext - 执行上下文](#executioncontext---执行上下文)
4. [GraphBuilder - 图构建器](#graphbuilder---图构建器)
5. [VariableResolver - 变量解析器](#variableresolver---变量解析器)
6. [核心算法详解](#核心算法详解)
7. [执行流程深度剖析](#执行流程深度剖析)
8. [设计模式与最佳实践](#设计模式与最佳实践)
9. [调试与优化技巧](#调试与优化技巧)
10. [实战练习](#实战练习)

---

## 模块概览

### 📁 文件结构

```
core/
├── engine.ts              # 270行 - 工作流引擎核心
├── context.ts             # 93行  - 执行上下文管理
├── graph-builder.ts       # 208行 - 图构建与拓扑排序
├── variable-resolver.ts   # 99行  - 变量解析器
└── index.ts               # 13行  - 模块导出
```

### 🎯 核心职责

| 模块 | 职责 | 关键类/函数 |
|------|------|------------|
| **engine.ts** | 工作流编排与执行 | `WorkflowEngine` |
| **context.ts** | 执行状态管理 | `ExecutionContext`, `VariableStore` |
| **graph-builder.ts** | DAG 构建与遍历 | `GraphBuilder` |
| **variable-resolver.ts** | 变量引用解析 | `VariableResolver` |

### 🔗 模块依赖关系

```mermaid
graph TB
    A[WorkflowEngine] --> B[ExecutionContext]
    A --> C[GraphBuilder]
    A --> D[NodeRegistry]
    A --> E[ExecutionLogger]
    B --> C
    B --> F[VariableResolver]
    B --> G[VariableStore]
```

---

## WorkflowEngine - 工作流引擎

### 📖 类定义

```typescript
export class WorkflowEngine implements IWorkflowEngine {
    private registry: NodeRegistry
    private config: Required<WorkflowEngineConfig>
    private workflowValidator: DefaultWorkflowValidator
    
    constructor(config: WorkflowEngineConfig = {})
    async execute(workflow, inputs, options?): Promise<WorkflowResult>
    validate(workflow): ValidationResult
    getRegistry(): NodeRegistry
    private generateExecutionId(): string
    private async executeNode(node, context, logger): Promise<NodeExecutionResult>
}
```

### 🔧 配置选项

```typescript
interface WorkflowEngineConfig {
    ollamaBaseUrl?: string      // 默认: 'http://localhost:11434'
    defaultTimeout?: number      // 默认: 30000ms
    verbose?: boolean            // 默认: false
}
```

### 🚀 核心方法: `execute()`

#### 执行流程图

```mermaid
sequenceDiagram
    participant Client as 调用方
    participant Engine as WorkflowEngine
    participant Validator as WorkflowValidator
    participant Builder as GraphBuilder
    participant Context as ExecutionContext
    participant Executor as NodeExecutor
    participant Logger as ExecutionLogger
    
    Client->>Engine: execute(workflow, inputs)
    Engine->>Engine: generateExecutionId()
    Engine->>Logger: createExecutionLogger()
    
    Note over Engine: 阶段1: 验证
    Engine->>Validator: validate(workflow)
    Validator-->>Engine: ValidationResult
    
    Note over Engine: 阶段2: 初始化
    Engine->>Context: createExecutionContext()
    Engine->>Builder: new GraphBuilder(workflow)
    
    Note over Engine: 阶段3: 检查环
    Engine->>Builder: hasCycle()
    Builder-->>Engine: boolean
    
    Note over Engine: 阶段4: 拓扑排序
    Engine->>Builder: getExecutionOrder()
    Builder-->>Engine: WorkflowNode[]
    
    Note over Engine: 阶段5: 执行节点
    loop 遍历节点
        Engine->>Client: onNodeStart(nodeId, type, name)
        Engine->>Executor: executeNode(node, context, logger)
        Executor-->>Engine: NodeExecutionResult
        Engine->>Context: markNodeCompleted(nodeId)
        Engine->>Client: onNodeEnd(nodeId, result)
        
        alt 条件节点
            Engine->>Builder: selectBranch(nodeId, branchId)
            Engine->>Builder: getExecutionOrder() [重新排序]
        end
        
        alt 结束节点
            Engine->>Engine: 收集输出
        end
    end
    
    Note over Engine: 阶段6: 返回结果
    Engine-->>Client: WorkflowResult
```

#### 源码逐行解析

**第82-94行: 初始化阶段**

```typescript
async execute(workflow: WorkflowDefinition, inputs: WorkflowInput, options?: ExecuteOptions) {
    const executionId = this.generateExecutionId()  // 生成唯一ID: exec-{timestamp}-{random}
    const startTime = Date.now()                     // 记录开始时间
    const logger = createExecutionLogger(            // 创建日志记录器
        executionId, 
        this.config.verbose,                         // 是否详细日志
        options?.onLog                               // 日志回调
    )
    
    logger.info('Workflow execution started', {      // 记录开始日志
        workflowId: workflow.id,
        workflowName: workflow.name,
        inputs,
        nodeCount: workflow.nodes.length,
        edgeCount: workflow.edges.length,
    })
```

**第96-100行: 验证阶段**

```typescript
    // 1. 验证工作流
    const validation = this.validate(workflow)
    if (!validation.valid) {
        throw new Error(`Workflow validation failed: ${validation.errors?.join(', ')}`)
    }
```

**验证内容**:
- ✅ 必须有且仅有一个 `start` 节点
- ✅ 至少有一个 `end` 节点
- ✅ 所有边的 source/target 必须存在
- ✅ 节点 ID 唯一性

**第102-117行: 构建执行图**

```typescript
    // 2. 创建执行上下文
    const context = createExecutionContext(executionId, workflow, inputs)
    
    // 3. 构建执行图（拓扑排序）
    const graphBuilder = new GraphBuilder(workflow)
    
    // 检查是否有环
    if (graphBuilder.hasCycle()) {
        throw new Error('Workflow contains a cycle')
    }
    
    let executionOrder = graphBuilder.getExecutionOrder()
    
    logger.debug('Execution order determined', {
        order: executionOrder.map(n => `${n.id}(${n.type})`)
    })
```

**第119-166行: 执行节点循环**

```typescript
    // 4. 按顺序执行节点
    let finalOutputs: Record<string, unknown> = {}
    const executedNodes = new Set<string>()
    
    for (const node of executionOrder) {
        // 跳过已执行的节点
        if (executedNodes.has(node.id)) {
            continue
        }
        
        logger.setCurrentNode(node.id)
        
        // 调用节点开始回调
        const nodeName = (node.data?.label as string) || node.id
        options?.onNodeStart?.(node.id, node.type, nodeName)
        
        // 🔥 执行节点
        const result = await this.executeNode(node, context, logger)
        
        // 调用节点结束回调
        options?.onNodeEnd?.(node.id, result)
        
        if (!result.success) {
            throw result.error || new Error(`Node ${node.id} execution failed`)
        }
        
        executedNodes.add(node.id)
        context.markNodeCompleted(node.id)
        
        // 如果是结束节点，收集输出
        if (node.type === 'end') {
            finalOutputs = { ...finalOutputs, ...result.outputs }
        }
        
        // 🌿 处理条件节点的分支选择
        if (node.type === 'condition' && result.matchedBranch) {
            graphBuilder.selectBranch(node.id, result.matchedBranch)
            // 重新获取执行顺序（排除未选中分支）
            executionOrder = graphBuilder.getExecutionOrder()
            logger.debug('Branch selected, execution order updated', {
                selectedBranch: result.matchedBranch,
                newOrder: executionOrder.map(n => `${n.id}(${n.type})`)
            })
        }
        
        logger.setCurrentNode(null)
    }
```

**关键点**:
1. **跳过已执行节点**: 防止重复执行
2. **实时回调**: `onNodeStart` 和 `onNodeEnd` 支持 UI 实时更新
3. **条件分支**: 动态调整执行顺序
4. **输出收集**: 只从 `end` 节点收集最终输出

**第168-181行: 成功返回**

```typescript
    const duration = Date.now() - startTime
    
    logger.info('Workflow execution completed successfully', {
        duration,
        outputKeys: Object.keys(finalOutputs),
    })
    
    return {
        success: true,
        outputs: finalOutputs,
        executionId,
        duration,
        logs: logger.getEntries(),
    }
```

**第182-198行: 错误处理**

```typescript
} catch (error) {
    const duration = Date.now() - startTime
    
    logger.error('Workflow execution failed', {
        error: error instanceof Error ? error.message : String(error),
        duration,
    })
    
    return {
        success: false,
        outputs: {},
        error: error instanceof Error ? error : new Error(String(error)),
        executionId,
        duration,
        logs: logger.getEntries(),
    }
}
```

### 🔍 私有方法: `executeNode()`

**第204-238行: 节点执行逻辑**

```typescript
private async executeNode(
    node: WorkflowNode,
    context: ReturnType<typeof createExecutionContext>,
    logger: ReturnType<typeof createExecutionLogger>
): Promise<NodeExecutionResult> {
    // 1. 获取节点执行器
    const executor = this.registry.get(node.type)
    
    if (!executor) {
        throw new Error(`No executor registered for node type: ${node.type}`)
    }
    
    // 2. 收集上游节点的输出作为当前节点的输入
    const nodeInputs: Record<string, unknown> = {}
    const upstreamNodes = context.getUpstreamNodes(node.id)
    
    for (const upstreamId of upstreamNodes) {
        const outputs = context.variables.getNodeOutputs(upstreamId)
        if (outputs) {
            Object.assign(nodeInputs, outputs)  // 合并上游输出
        }
    }
    
    // 3. 对于 start 节点,包含工作流输入
    if (node.type === 'start') {
        Object.assign(nodeInputs, context.inputs)
    }
    
    // 4. 执行节点
    const result = await executor.execute(node.id, node.data.config || {}, context, logger)
    
    // 5. 添加输入到结果中
    result.inputs = nodeInputs
    
    return result
}
```

**设计亮点**:
- ✅ **自动依赖注入**: 自动收集上游节点输出
- ✅ **执行器解耦**: 通过注册表获取执行器
- ✅ **输入追踪**: 记录节点实际接收的输入

### 🎲 工具方法: `generateExecutionId()`

**第257-261行: 生成唯一执行ID**

```typescript
private generateExecutionId(): string {
    const timestamp = Date.now().toString(36)        // 时间戳转36进制
    const random = Math.random().toString(36).substring(2, 8)  // 随机数
    return `exec-${timestamp}-${random}`
}
```

**示例输出**: `exec-lm3k9x2-a7b3f1`

---

## ExecutionContext - 执行上下文

### 📖 核心接口

```typescript
interface ExecutionContext {
    readonly executionId: string
    readonly workflow: WorkflowDefinition
    readonly variables: VariableStore
    readonly inputs: WorkflowInput
    readonly startTime: Date
    
    resolveVariable(expression: string): unknown
    resolveText(text: string): string
    getUpstreamNodes(nodeId: string): string[]
    isNodeCompleted(nodeId: string): boolean
    markNodeCompleted(nodeId: string): void
}
```

### 🗄️ VariableStore - 变量存储

**第14-39行: 变量存储实现**

```typescript
class DefaultVariableStore implements VariableStore {
    private store: Map<string, Record<string, unknown>> = new Map()
    
    // 获取单个变量
    get(nodeId: string, variableName: string): unknown {
        const nodeOutputs = this.store.get(nodeId)
        return nodeOutputs?.[variableName]
    }
    
    // 设置单个变量
    set(nodeId: string, variableName: string, value: unknown): void {
        const nodeOutputs = this.store.get(nodeId) || {}
        nodeOutputs[variableName] = value
        this.store.set(nodeId, nodeOutputs)
    }
    
    // 获取节点所有输出
    getNodeOutputs(nodeId: string): Record<string, unknown> | undefined {
        return this.store.get(nodeId)
    }
    
    // 设置节点所有输出
    setNodeOutputs(nodeId: string, outputs: Record<string, unknown>): void {
        this.store.set(nodeId, outputs)
    }
    
    // 获取所有变量
    getAll(): Map<string, Record<string, unknown>> {
        return new Map(this.store)
    }
}
```

**数据结构**:

```
Map {
  "start-1" => { userName: "Alice", question: "..." },
  "llm-1" => { output: "...", tokens: 150 },
  "http-1" => { status: 200, data: {...} }
}
```

### 🏗️ DefaultExecutionContext - 执行上下文实现

**第44-85行: 上下文实现**

```typescript
class DefaultExecutionContext implements ExecutionContext {
    readonly executionId: string
    readonly workflow: WorkflowDefinition
    readonly variables: VariableStore
    readonly inputs: WorkflowInput
    readonly startTime: Date
    
    private completedNodes: Set<string> = new Set()
    private graphBuilder: GraphBuilder
    private variableResolver: VariableResolver
    
    constructor(executionId: string, workflow: WorkflowDefinition, inputs: WorkflowInput) {
        this.executionId = executionId
        this.workflow = workflow
        this.inputs = inputs
        this.startTime = new Date()
        this.variables = new DefaultVariableStore()
        this.graphBuilder = new GraphBuilder(workflow)
        this.variableResolver = new VariableResolver()
    }
    
    // 解析单个变量表达式: ${llm-1.output}
    resolveVariable(expression: string): unknown {
        const { value, found } = this.variableResolver.resolveExpression(expression, this.variables)
        return found ? value : undefined
    }
    
    // 解析文本中的所有变量
    resolveText(text: string): string {
        return this.variableResolver.resolveText(text, this.variables)
    }
    
    // 获取上游节点列表
    getUpstreamNodes(nodeId: string): string[] {
        return this.graphBuilder.getUpstreamNodes(nodeId)
    }
    
    // 检查节点是否已完成
    isNodeCompleted(nodeId: string): boolean {
        return this.completedNodes.has(nodeId)
    }
    
    // 标记节点完成
    markNodeCompleted(nodeId: string): void {
        this.completedNodes.add(nodeId)
    }
}
```

**职责分离**:
- ✅ `VariableStore`: 存储节点输出
- ✅ `GraphBuilder`: 图结构查询
- ✅ `VariableResolver`: 变量解析
- ✅ `completedNodes`: 执行状态追踪

---

## GraphBuilder - 图构建器

### 📖 类定义

```typescript
export class GraphBuilder {
    private workflow: WorkflowDefinition
    private adjacencyList: Map<string, string[]>           // 邻接表(正向)
    private reverseAdjacencyList: Map<string, string[]>    // 反向邻接表
    private inDegree: Map<string, number>                  // 入度表
    private excludedNodes: Set<string>                     // 排除的节点
    
    constructor(workflow: WorkflowDefinition)
    private buildGraph(): void
    getExecutionOrder(): WorkflowNode[]
    selectBranch(conditionNodeId: string, selectedBranchId: string): void
    private excludeSubtree(nodeId: string): void
    getUpstreamNodes(nodeId: string): string[]
    getAllUpstreamNodes(nodeId: string): string[]
    hasCycle(): boolean
}
```

### 🏗️ 核心方法: `buildGraph()`

**第33-54行: 构建图结构**

```typescript
private buildGraph(): void {
    // 1. 初始化所有节点
    for (const node of this.workflow.nodes) {
        this.adjacencyList.set(node.id, [])
        this.reverseAdjacencyList.set(node.id, [])
        this.inDegree.set(node.id, 0)
    }
    
    // 2. 添加边
    for (const edge of this.workflow.edges) {
        // 正向邻接表: source -> [targets]
        const targets = this.adjacencyList.get(edge.source) || []
        targets.push(edge.target)
        this.adjacencyList.set(edge.source, targets)
        
        // 反向邻接表: target -> [sources]
        const sources = this.reverseAdjacencyList.get(edge.target) || []
        sources.push(edge.source)
        this.reverseAdjacencyList.set(edge.target, sources)
        
        // 入度: target 的入度 +1
        const degree = this.inDegree.get(edge.target) || 0
        this.inDegree.set(edge.target, degree + 1)
    }
}
```

**数据结构示例**:

```
工作流:
  start-1 -> llm-1 -> condition-1 -> http-1 -> end-1
                                  -> end-2

adjacencyList:
  start-1: [llm-1]
  llm-1: [condition-1]
  condition-1: [http-1, end-2]
  http-1: [end-1]
  end-1: []
  end-2: []

reverseAdjacencyList:
  start-1: []
  llm-1: [start-1]
  condition-1: [llm-1]
  http-1: [condition-1]
  end-1: [http-1]
  end-2: [condition-1]

inDegree:
  start-1: 0
  llm-1: 1
  condition-1: 1
  http-1: 1
  end-1: 1
  end-2: 1
```

### 🔀 核心算法: 拓扑排序 `getExecutionOrder()`

**第59-103行: Kahn 算法实现**

```typescript
getExecutionOrder(): WorkflowNode[] {
    const result: WorkflowNode[] = []
    const visited = new Set<string>()
    const queue: string[] = []
    
    // 创建入度副本(避免修改原始数据)
    const inDegreeCopy = new Map(this.inDegree)
    
    // 1. 找到所有入度为0的节点(起始节点)
    for (const [nodeId, degree] of inDegreeCopy) {
        if (degree === 0 && !this.excludedNodes.has(nodeId)) {
            queue.push(nodeId)
        }
    }
    
    // 2. BFS 遍历
    while (queue.length > 0) {
        const nodeId = queue.shift()!
        
        if (visited.has(nodeId) || this.excludedNodes.has(nodeId)) {
            continue
        }
        
        visited.add(nodeId)
        
        // 添加到结果
        const node = this.workflow.nodes.find(n => n.id === nodeId)
        if (node) {
            result.push(node)
        }
        
        // 3. 更新后继节点的入度
        const successors = this.adjacencyList.get(nodeId) || []
        for (const successor of successors) {
            if (this.excludedNodes.has(successor)) continue
            
            const degree = inDegreeCopy.get(successor)! - 1
            inDegreeCopy.set(successor, degree)
            
            // 入度为0,加入队列
            if (degree === 0) {
                queue.push(successor)
            }
        }
    }
    
    return result
}
```

**算法复杂度**:
- **时间复杂度**: O(V + E) - V是节点数,E是边数
- **空间复杂度**: O(V)

**执行示例**:

```
初始状态:
  queue: [start-1]
  inDegreeCopy: {start-1:0, llm-1:1, condition-1:1, http-1:1, end-1:1, end-2:1}

第1轮:
  处理: start-1
  更新: llm-1 入度 1->0
  queue: [llm-1]
  result: [start-1]

第2轮:
  处理: llm-1
  更新: condition-1 入度 1->0
  queue: [condition-1]
  result: [start-1, llm-1]

第3轮:
  处理: condition-1
  更新: http-1 入度 1->0, end-2 入度 1->0
  queue: [http-1, end-2]
  result: [start-1, llm-1, condition-1]

...
```

### 🌿 分支选择: `selectBranch()`

**第109-118行: 条件分支处理**

```typescript
selectBranch(conditionNodeId: string, selectedBranchId: string): void {
    const edges = this.workflow.edges.filter(e => e.source === conditionNodeId)
    
    for (const edge of edges) {
        // 如果不是选中的分支,排除该分支的所有后续节点
        if (edge.sourceHandle !== selectedBranchId) {
            this.excludeSubtree(edge.target)
        }
    }
}
```

**第123-138行: 递归排除子树**

```typescript
private excludeSubtree(nodeId: string): void {
    if (this.excludedNodes.has(nodeId)) return
    
    this.excludedNodes.add(nodeId)
    
    const successors = this.adjacencyList.get(nodeId) || []
    for (const successor of successors) {
        // 检查是否有其他未排除的入边
        const predecessors = this.reverseAdjacencyList.get(successor) || []
        const hasActiveInEdge = predecessors.some(p => !this.excludedNodes.has(p))
        
        // 只有当所有入边都被排除时,才排除该节点
        if (!hasActiveInEdge) {
            this.excludeSubtree(successor)
        }
    }
}
```

**示例**:

```
工作流:
  condition-1 --[intent-0]--> http-1 --> end-1
              --[intent-1]--> end-2

选择分支: intent-0
  排除: end-2 (因为 intent-1 分支未选中)
  保留: http-1, end-1
```

### 🔍 环检测: `hasCycle()`

**第172-199行: DFS 环检测**

```typescript
hasCycle(): boolean {
    const visited = new Set<string>()
    const inStack = new Set<string>()  // 当前递归栈
    
    const dfs = (nodeId: string): boolean => {
        if (inStack.has(nodeId)) return true   // 发现环!
        if (visited.has(nodeId)) return false  // 已访问过
        
        visited.add(nodeId)
        inStack.add(nodeId)  // 加入递归栈
        
        const successors = this.adjacencyList.get(nodeId) || []
        for (const successor of successors) {
            if (dfs(successor)) return true
        }
        
        inStack.delete(nodeId)  // 退出递归栈
        return false
    }
    
    for (const node of this.workflow.nodes) {
        if (!visited.has(node.id)) {
            if (dfs(node.id)) return true
        }
    }
    
    return false
}
```

**算法原理**: 使用 DFS + 递归栈检测回边

**示例**:

```
有环:
  A -> B -> C -> A
  
  DFS(A): inStack=[A]
    DFS(B): inStack=[A,B]
      DFS(C): inStack=[A,B,C]
        DFS(A): A in inStack! 发现环!

无环:
  A -> B -> C
  
  DFS(A): inStack=[A]
    DFS(B): inStack=[A,B]
      DFS(C): inStack=[A,B,C]
        无后继,退出
      inStack=[A,B]
    inStack=[A]
  inStack=[]
```

---

## VariableResolver - 变量解析器

### 📖 类定义

```typescript
export class VariableResolver {
    resolveExpression(expression: string, variableStore: VariableStore): { value: unknown; found: boolean }
    resolveText(text: string, variableStore: VariableStore): string
    extractVariables(text: string): Array<{ nodeId: string; variableName: string }>
    isValidExpression(expression: string): boolean
}
```

### 🔤 正则表达式

**第13行: 变量表达式正则**

```typescript
const VARIABLE_REGEX = /\$\{([^.}]+)\.([^}]+)\}/g
```

**匹配规则**:
- `\$\{`: 字面量 `${`
- `([^.}]+)`: 捕获组1 - nodeId (不包含 `.` 和 `}`)
- `\.`: 字面量 `.`
- `([^}]+)`: 捕获组2 - variableName (不包含 `}`)
- `\}`: 字面量 `}`
- `g`: 全局匹配

**匹配示例**:

```
✅ ${llm-1.output}        -> nodeId: "llm-1", variableName: "output"
✅ ${start-1.userName}    -> nodeId: "start-1", variableName: "userName"
✅ ${http-1.data.user}    -> nodeId: "http-1", variableName: "data.user"
❌ ${llm-1}               -> 不匹配(缺少变量名)
❌ $llm-1.output          -> 不匹配(缺少花括号)
```

### 🔍 核心方法: `resolveExpression()`

**第25-36行: 解析单个表达式**

```typescript
resolveExpression(expression: string, variableStore: VariableStore): { value: unknown; found: boolean } {
    const match = expression.match(/^\$\{([^.}]+)\.([^}]+)\}$/)
    
    if (!match) {
        return { value: expression, found: false }  // 不是变量表达式,返回原值
    }
    
    const [, nodeId, variableName] = match
    const value = variableStore.get(nodeId, variableName)
    
    return { value, found: value !== undefined }
}
```

**使用示例**:

```typescript
const store = new DefaultVariableStore()
store.setNodeOutputs('llm-1', { output: 'Hello', tokens: 100 })

const resolver = new VariableResolver()

// 解析成功
resolver.resolveExpression('${llm-1.output}', store)
// => { value: 'Hello', found: true }

// 变量不存在
resolver.resolveExpression('${llm-1.notExist}', store)
// => { value: undefined, found: false }

// 不是变量表达式
resolver.resolveExpression('plain text', store)
// => { value: 'plain text', found: false }
```

### 📝 核心方法: `resolveText()`

**第44-63行: 解析文本中的所有变量**

```typescript
resolveText(text: string, variableStore: VariableStore): string {
    // 重置正则的 lastIndex (全局正则有状态)
    VARIABLE_REGEX.lastIndex = 0
    
    return text.replace(VARIABLE_REGEX, (match, nodeId, variableName) => {
        const value = variableStore.get(nodeId, variableName)
        
        if (value === undefined) {
            // 未找到变量,保留原始表达式
            return match
        }
        
        // 将值转换为字符串
        if (typeof value === 'object') {
            return JSON.stringify(value)
        }
        
        return String(value)
    })
}
```

**使用示例**:

```typescript
const store = new DefaultVariableStore()
store.setNodeOutputs('start-1', { userName: 'Alice', age: 25 })
store.setNodeOutputs('llm-1', { output: 'Hello' })

const resolver = new VariableResolver()

// 单个变量
resolver.resolveText('User: ${start-1.userName}', store)
// => 'User: Alice'

// 多个变量
resolver.resolveText('${llm-1.output}, ${start-1.userName}!', store)
// => 'Hello, Alice!'

// 对象类型
resolver.resolveText('Age: ${start-1.age}', store)
// => 'Age: 25'

// 变量不存在
resolver.resolveText('Missing: ${llm-1.notExist}', store)
// => 'Missing: ${llm-1.notExist}' (保留原样)
```

### 🔎 工具方法: `extractVariables()`

**第68-83行: 提取所有变量引用**

```typescript
extractVariables(text: string): Array<{ nodeId: string; variableName: string }> {
    const variables: Array<{ nodeId: string; variableName: string }> = []
    
    VARIABLE_REGEX.lastIndex = 0
    
    let match
    while ((match = VARIABLE_REGEX.exec(text)) !== null) {
        variables.push({
            nodeId: match[1],
            variableName: match[2],
        })
    }
    
    return variables
}
```

**使用示例**:

```typescript
const text = 'User ${start-1.userName} asked: ${start-1.question}, LLM replied: ${llm-1.output}'

resolver.extractVariables(text)
// => [
//   { nodeId: 'start-1', variableName: 'userName' },
//   { nodeId: 'start-1', variableName: 'question' },
//   { nodeId: 'llm-1', variableName: 'output' }
// ]
```

**应用场景**:
- ✅ 依赖分析: 确定节点依赖哪些上游节点
- ✅ 验证: 检查引用的变量是否存在
- ✅ 优化: 提前加载需要的变量

---

## 核心算法详解

### 1️⃣ 拓扑排序 (Kahn 算法)

**算法步骤**:

```
1. 计算所有节点的入度
2. 将入度为0的节点加入队列
3. 循环:
   a. 从队列取出节点
   b. 将该节点加入结果
   c. 遍历该节点的所有后继节点
   d. 将后继节点的入度-1
   e. 如果后继节点入度变为0,加入队列
4. 返回结果
```

**时间复杂度**: O(V + E)
**空间复杂度**: O(V)

**优势**:
- ✅ 简单易懂
- ✅ 可以检测环(如果结果长度 < 节点数,说明有环)
- ✅ 支持动态排除节点

### 2️⃣ 环检测 (DFS + 递归栈)

**算法步骤**:

```
1. 维护两个集合: visited(已访问), inStack(递归栈)
2. 对每个未访问的节点执行 DFS:
   a. 将节点标记为已访问,加入递归栈
   b. 遍历所有后继节点:
      - 如果后继节点在递归栈中,发现环!
      - 否则递归访问后继节点
   c. 退出递归栈
3. 如果所有节点都访问完毕,无环
```

**时间复杂度**: O(V + E)
**空间复杂度**: O(V)

**关键点**: `inStack` 记录当前 DFS 路径,如果遇到路径中的节点,说明有环

### 3️⃣ 变量解析 (正则替换)

**算法步骤**:

```
1. 使用正则表达式匹配所有 ${nodeId.variableName}
2. 对每个匹配:
   a. 提取 nodeId 和 variableName
   b. 从 VariableStore 获取值
   c. 如果值存在,转换为字符串替换
   d. 如果值不存在,保留原表达式
3. 返回替换后的文本
```

**时间复杂度**: O(n) - n是文本长度
**空间复杂度**: O(m) - m是变量数量

---

## 执行流程深度剖析

### 🔄 完整执行流程

```mermaid
graph TB
    Start[开始] --> Init[初始化]
    Init --> Validate[验证工作流]
    Validate --> CreateContext[创建执行上下文]
    CreateContext --> BuildGraph[构建执行图]
    BuildGraph --> CheckCycle{检查环?}
    CheckCycle -->|有环| Error[抛出错误]
    CheckCycle -->|无环| TopoSort[拓扑排序]
    TopoSort --> LoopStart{遍历节点}
    
    LoopStart -->|下一个节点| GetExecutor[获取执行器]
    GetExecutor --> CollectInputs[收集上游输出]
    CollectInputs --> ExecuteNode[执行节点]
    ExecuteNode --> CheckSuccess{成功?}
    CheckSuccess -->|失败| Error
    CheckSuccess -->|成功| MarkComplete[标记完成]
    MarkComplete --> CheckType{节点类型?}
    
    CheckType -->|end| CollectOutput[收集输出]
    CheckType -->|condition| SelectBranch[选择分支]
    CheckType -->|其他| Continue[继续]
    
    CollectOutput --> Continue
    SelectBranch --> ReSort[重新排序]
    ReSort --> Continue
    Continue --> LoopStart
    
    LoopStart -->|完成| Return[返回结果]
    Return --> End[结束]
    Error --> ReturnError[返回错误]
    ReturnError --> End
```

### 📊 状态转换图

```mermaid
stateDiagram-v2
    [*] --> Initializing: execute()
    Initializing --> Validating: 生成ID,创建Logger
    Validating --> Building: 验证通过
    Validating --> Failed: 验证失败
    Building --> Sorting: 构建图
    Sorting --> Executing: 拓扑排序
    Executing --> ExecutingNode: 遍历节点
    ExecutingNode --> ExecutingNode: 执行下一个节点
    ExecutingNode --> BranchSelection: 条件节点
    BranchSelection --> Executing: 重新排序
    ExecutingNode --> Completed: 所有节点完成
    Completed --> [*]: 返回结果
    Failed --> [*]: 返回错误
```

### 🎯 关键时间点

```typescript
// 示例执行时间线
{
  "0ms": "execute() 调用",
  "1ms": "生成 executionId: exec-lm3k9x2-a7b3f1",
  "2ms": "创建 ExecutionLogger",
  "3ms": "验证工作流",
  "5ms": "创建 ExecutionContext",
  "6ms": "构建 GraphBuilder",
  "7ms": "检查环",
  "8ms": "拓扑排序",
  "10ms": "开始执行 start-1",
  "12ms": "完成 start-1",
  "15ms": "开始执行 llm-1",
  "1200ms": "完成 llm-1 (LLM 调用耗时)",
  "1202ms": "开始执行 condition-1",
  "1450ms": "完成 condition-1, 选择分支 intent-0",
  "1451ms": "重新排序,排除 end-2",
  "1455ms": "开始执行 http-1",
  "1650ms": "完成 http-1",
  "1652ms": "开始执行 end-1",
  "1654ms": "完成 end-1, 收集输出",
  "1655ms": "返回结果, 总耗时: 1655ms"
}
```

---

## 设计模式与最佳实践

### 1️⃣ 单一职责原则 (SRP)

每个类只负责一件事:

- `WorkflowEngine`: 编排执行
- `ExecutionContext`: 状态管理
- `GraphBuilder`: 图算法
- `VariableResolver`: 变量解析
- `VariableStore`: 数据存储

### 2️⃣ 依赖注入 (DI)

```typescript
class WorkflowEngine {
    constructor(config: WorkflowEngineConfig = {}) {
        this.registry = createDefaultRegistry()  // 可替换
        this.workflowValidator = createDefaultWorkflowValidator()  // 可替换
    }
}
```

### 3️⃣ 策略模式

通过 `NodeRegistry` 动态选择执行器:

```typescript
const executor = this.registry.get(node.type)
const result = await executor.execute(...)
```

### 4️⃣ 观察者模式

通过回调函数实现事件通知:

```typescript
options?.onNodeStart?.(nodeId, nodeType, nodeName)
options?.onNodeEnd?.(nodeId, result)
options?.onLog?.(entry)
```

### 5️⃣ 不可变性

```typescript
// 创建副本而非修改原始数据
const inDegreeCopy = new Map(this.inDegree)
```

### 6️⃣ 错误处理

```typescript
try {
    // 执行逻辑
} catch (error) {
    // 统一错误处理
    return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
        ...
    }
}
```

---

## 调试与优化技巧

### 🐛 调试技巧

#### 1. 启用详细日志

```typescript
const engine = createWorkflowEngine({ verbose: true })
```

#### 2. 使用回调监控执行

```typescript
const result = await engine.execute(workflow, inputs, {
    onNodeStart: (nodeId, type, name) => {
        console.log(`[START] ${nodeId} (${type}): ${name}`)
    },
    onNodeEnd: (nodeId, result) => {
        console.log(`[END] ${nodeId}:`, result.success ? '✅' : '❌')
    },
    onLog: (entry) => {
        console.log(`[LOG] ${entry.level}: ${entry.message}`)
    }
})
```

#### 3. 检查执行顺序

```typescript
const graphBuilder = new GraphBuilder(workflow)
const order = graphBuilder.getExecutionOrder()
console.log('Execution order:', order.map(n => n.id))
```

#### 4. 查看变量存储

```typescript
const allVars = context.variables.getAll()
console.log('All variables:', Object.fromEntries(allVars))
```

#### 5. 断点调试

在 VSCode 中设置断点:
- `engine.ts:135` - 节点执行前
- `engine.ts:155` - 条件分支选择
- `graph-builder.ts:74` - 拓扑排序循环
- `variable-resolver.ts:48` - 变量替换

### ⚡ 性能优化

#### 1. 缓存执行顺序

```typescript
// 避免重复计算
private cachedOrder: WorkflowNode[] | null = null

getExecutionOrder(): WorkflowNode[] {
    if (this.cachedOrder && this.excludedNodes.size === 0) {
        return this.cachedOrder
    }
    
    const order = this.computeExecutionOrder()
    
    if (this.excludedNodes.size === 0) {
        this.cachedOrder = order
    }
    
    return order
}
```

#### 2. 并行执行独立节点

```typescript
// 识别可并行执行的节点
const parallelGroups = this.identifyParallelGroups(executionOrder)

for (const group of parallelGroups) {
    await Promise.all(group.map(node => this.executeNode(node, context, logger)))
}
```

#### 3. 变量解析优化

```typescript
// 预编译变量表达式
class CompiledVariableResolver {
    private cache = new Map<string, RegExpMatchArray>()
    
    resolveExpression(expression: string, store: VariableStore) {
        let match = this.cache.get(expression)
        if (!match) {
            match = expression.match(/^\$\{([^.}]+)\.([^}]+)\}$/)
            if (match) this.cache.set(expression, match)
        }
        // ...
    }
}
```

---

## 实战练习

### 练习1: 添加节点执行超时

**目标**: 为每个节点添加超时控制

```typescript
// 修改 executeNode 方法
private async executeNode(node, context, logger) {
    const timeout = this.config.defaultTimeout
    
    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`Node ${node.id} timeout after ${timeout}ms`)), timeout)
    })
    
    const executor = this.registry.get(node.type)
    const executionPromise = executor.execute(node.id, node.data.config || {}, context, logger)
    
    const result = await Promise.race([executionPromise, timeoutPromise])
    
    return result
}
```

### 练习2: 实现节点重试机制

**目标**: 节点执行失败时自动重试

```typescript
private async executeNodeWithRetry(node, context, logger, maxRetries = 3) {
    let lastError: Error | undefined
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            logger.info(`Executing node ${node.id}, attempt ${attempt}/${maxRetries}`)
            return await this.executeNode(node, context, logger)
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error))
            logger.warn(`Node ${node.id} failed, attempt ${attempt}/${maxRetries}`, { error: lastError.message })
            
            if (attempt < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, 1000 * attempt))  // 指数退避
            }
        }
    }
    
    throw lastError
}
```

### 练习3: 实现执行暂停/恢复

**目标**: 支持暂停工作流执行并恢复

```typescript
class PausableWorkflowEngine extends WorkflowEngine {
    private isPaused = false
    private pausePromise: Promise<void> | null = null
    private resumeCallback: (() => void) | null = null
    
    pause() {
        this.isPaused = true
        this.pausePromise = new Promise(resolve => {
            this.resumeCallback = resolve
        })
    }
    
    resume() {
        this.isPaused = false
        this.resumeCallback?.()
        this.pausePromise = null
        this.resumeCallback = null
    }
    
    private async executeNode(node, context, logger) {
        // 检查是否暂停
        if (this.isPaused && this.pausePromise) {
            logger.info(`Execution paused at node ${node.id}`)
            await this.pausePromise
            logger.info(`Execution resumed at node ${node.id}`)
        }
        
        return super.executeNode(node, context, logger)
    }
}
```

### 练习4: 实现执行快照

**目标**: 保存执行状态,支持从断点恢复

```typescript
interface ExecutionSnapshot {
    executionId: string
    completedNodes: string[]
    variables: Map<string, Record<string, unknown>>
    currentNodeIndex: number
}

class SnapshotableWorkflowEngine extends WorkflowEngine {
    saveSnapshot(context: ExecutionContext, currentNodeIndex: number): ExecutionSnapshot {
        return {
            executionId: context.executionId,
            completedNodes: Array.from(context['completedNodes']),
            variables: context.variables.getAll(),
            currentNodeIndex
        }
    }
    
    async resumeFromSnapshot(workflow: WorkflowDefinition, snapshot: ExecutionSnapshot, options?: ExecuteOptions) {
        // 恢复上下文
        const context = createExecutionContext(snapshot.executionId, workflow, {})
        
        // 恢复变量
        for (const [nodeId, outputs] of snapshot.variables) {
            context.variables.setNodeOutputs(nodeId, outputs)
        }
        
        // 恢复完成状态
        for (const nodeId of snapshot.completedNodes) {
            context.markNodeCompleted(nodeId)
        }
        
        // 从断点继续执行
        const graphBuilder = new GraphBuilder(workflow)
        const executionOrder = graphBuilder.getExecutionOrder()
        const remainingNodes = executionOrder.slice(snapshot.currentNodeIndex)
        
        // 执行剩余节点...
    }
}
```

---

## 📚 总结

### 核心要点

1. **WorkflowEngine** 是整个执行流程的指挥中心
   - 负责验证、初始化、编排、执行、错误处理
   - 支持实时回调,实现 UI 交互

2. **ExecutionContext** 是执行状态的容器
   - 存储变量、追踪完成状态
   - 提供变量解析和图查询接口

3. **GraphBuilder** 实现 DAG 算法
   - Kahn 算法拓扑排序
   - DFS 环检测
   - 动态分支选择

4. **VariableResolver** 处理变量引用
   - 正则表达式匹配 `${nodeId.variableName}`
   - 支持文本中多变量替换
   - 类型转换和错误处理

### 学习路径建议

1. **第1天**: 阅读本指南,理解整体架构
2. **第2天**: 运行示例,打断点调试执行流程
3. **第3天**: 深入研究 `GraphBuilder` 的拓扑排序算法
4. **第4天**: 实现练习1和2(超时、重试)
5. **第5天**: 实现练习3和4(暂停、快照)

### 下一步

- [ ] 阅读 `nodes/` 目录,学习节点执行器实现
- [ ] 阅读 `validators/` 目录,学习验证逻辑
- [ ] 阅读 `logger/` 目录,学习日志系统
- [ ] 实现自定义节点类型
- [ ] 优化执行性能

---

**祝学习愉快! 🎉**
