'use client'

import { IconHistory } from '@tabler/icons-react'
import { Edge, Node } from '@xyflow/react'
import clsx from 'clsx'
import { ChevronDownIcon, History, Play, PlayCircle, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'

import { getColor, getIcon } from '../icon-map'
import { DynamicFormRenderer } from './dynamic-form-renderer'
import { FlowContext } from './types'

interface SettingsProps {
    node?: Node | null
    onUpdateNode?: (nodeId: string, data: any) => void
    /** 所有节点 */
    nodes?: Node[]
    /** 所有边 */
    edges?: Edge[]
}

export function Settings({ node, onUpdateNode, nodes = [], edges = [] }: SettingsProps) {
    const NodeIcon = node?.type && getIcon(node.type)

    const handleSave = (data: any) => {
        if (node && onUpdateNode) {
            onUpdateNode(node.id, {
                ...node.data,
                config: data,
            })
        }
    }

    const flowContext: FlowContext = {
        nodes,
        edges,
    }

    return (
        <div className="w-[400px] flex flex-col items-end max-h-screen">
            {node && (
                <div className="w-full bg-white py-4 rounded-md shadow-md">
                    <div className="flex items-center justify-between px-4 mb-6">
                        <div className="flex items-center">
                            {node?.type && (
                                <div className={clsx('mr-3 text-white rounded-lg p-2 shadow-sm', node.type && getColor(node.type))}>
                                    {NodeIcon}
                                </div>
                            )}
                            <span className="font-bold">{node?.type}</span>
                        </div>
                        <Button variant="outline" size="icon-sm">
                            <X />
                        </Button>
                    </div>
                    <div className="space-y-4 px-4 overflow-y-auto h-[calc(100vh-200px)]">
                        {node && <DynamicFormRenderer node={node} onSave={handleSave} flowContext={flowContext} />}
                    </div>
                </div>
            )}
        </div>
    )
}
