import { ConditionNode } from './condition-node'
import { EndNode } from './end-node'
import { LLMNode } from './llm-node'
import { StartNode } from './start-node'
import { ToolNode } from './tool-node'

export const nodeTypes = {
    start: StartNode,
    llm: LLMNode,
    tool: ToolNode,
    end: EndNode,
    condition: ConditionNode,
}

export { StartNode }
export { LLMNode }
export { ToolNode }
export { EndNode }
export { ConditionNode }
