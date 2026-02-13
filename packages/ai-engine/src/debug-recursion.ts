// 1. 简单环 (A -> B -> C -> A)
const graphSimpleCycle = {
    A: ['B'],
    B: ['C'],
    C: ['A'],
    D: ['E'],
    E: [],
}

// 2. 自环 (A -> A) - 最极致的环
const graphSelfLoop = {
    A: ['A'],
    B: ['C'],
    C: [],
}

// 3. 菱形结构 (无环，但在朴素DFS中容易误判为环)
//    A
//   / \
//  B   C
//   \ /
//    D
const graphDiamond = {
    A: ['B', 'C'],
    B: ['D'],
    C: ['D'],
    D: [],
}

// 4. 复杂还是不复杂？(看起来像环其实不是) - 6字形
// A -> B -> C
//      |    |
//      v    v
//      D -> E
const graphSixShape = {
    A: ['B'],
    B: ['C', 'D'],
    C: ['E'],
    D: ['E'],
    E: [],
}

// 5. 真的复杂环 (8字形双环)
// A -> B -> C -> A (环1)
//      |
//      v
//      D -> E -> D (环2)
const graphDoubleCycle = {
    A: ['B'],
    B: ['C', 'D'],
    C: ['A'],
    D: ['E'],
    E: ['D'],
}

const graph = graphDiamond // 👈 你可以修改这里来测试不同的图

/**
  三色标记法：
  1. 白色-0：未被访问过
  2. 灰色-1：正在访问中
  3. 黑色-2：已访问过，安全无环
  
  核心思路：(优先把灰色判断前置)
  - 遇到白色，标记为灰色，然后遍历它的邻居
  - 遇到灰色，说明有环（遇到了祖先，或者遇到了正在处理的自己）
  - 遇到黑色，安全，直接跳过
  - 邻居都处理完了，把自己标记为黑色，回溯。
 */

// 灰色：[]
// 邻居节点都标记为灰色之后，再标记为黑色
// 黑色:[]
function hasCycle(graph: Record<string, string[]>): boolean {
    // 0 1 2
    const colors = new Map<string, number>()

    // 取出图的所有节点
    const nodes = Object.keys(graph)

    function dfs(node: string): boolean {
        // 当前节点的颜色
        const state = colors.get(node) || 0 // 初始，默认为白色；

        // 如果当前节点已经是灰色，说明有环
        if (state === 1) return true

        // 如果当前节点是黑色，跳过，返回false
        if (state === 2) return false

        // 如果当前节点是白色，标记为灰色；继续检查它的邻居
        colors.set(node, 1)

        const neighbors = graph[node] || []
        for (const neighbor of neighbors) {
            // 如果邻居检查到有环，那么直接结束；
            if (dfs(neighbor)) return true
        }

        // 邻居都处理完了，没发现环，标记为黑色；
        colors.set(node, 2)
        // 回溯
        return false
    }

    for (const node of nodes) {
        if (dfs(node)) return true
    }

    return false
}

// [[0,1], [0,2], [1,3], [2,3]]
/**
 *
 * 找出所有入度为0的节点，放入待办队列queue
 * 当队列不为空
 *  - 取queue队列第一个节点
 *  - 将该节点加入结果队列
 *  - 遍历该节点的邻居，将邻居入度减一
 *  - 如果某个邻居入度变成0，将其放入结果队列
 * 最后结果队列长度等于节点总数，则排序成功；否则图中有环
 */
function toplogicalOrder(nodeCounts: number, edges: number[][]) {
    // 各节点与其关联的上下游节点
    /**
     * {
     *  0: [],
     *  1: [],
     *  2: [],
     * }
     */
    const adj: Map<number, number[]> = new Map()
    // 记录各节点的入度数
    const inDegree: number[] = new Array(nodeCounts).fill(0) // 0->1 0->2 1->3 ... 被指向的节点，要记录它的入度数
    // 最终的结果队列
    const result = []

    // 初始化邻接表和入度数
    for (const [u, v] of edges) {
        if (!adj.has(u)) adj.set(u, [])
        adj.get(u)?.push(v)
        inDegree[v]++
    }

    // 将入度数为0的节点，加入待办队列queue
    const queue: number[] = []
    for (let i = 0; i < inDegree.length; i++) {
        if (inDegree[i] === 0) {
            queue.push(i)
        }
    }

    // 遍历queue
    while (queue.length > 0) {
        // 取第一个节点
        const node = queue.shift()!

        // 将该节点加入result结果队列
        result.push(node)

        // 遍历该节点的邻居节点
        const neighbors = adj.get(node) || []

        // 将邻居节点的入度减一
        for (const neighbor of neighbors) {
            inDegree[neighbor]--
            if (inDegree[neighbor] === 0) queue.push(neighbor)
        }
    }

    // 是否有环？
    if (result.length !== nodeCounts) {
        throw new Error('该图存在环！！！')
    }

    return result
}
