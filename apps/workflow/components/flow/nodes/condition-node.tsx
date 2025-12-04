import type { NodeProps } from '@xyflow/react'
import { Position } from '@xyflow/react'
import clsx from 'clsx'
import React, { useState } from 'react'

import { Handle } from '../handle'
import { ICON_MAP } from '../icon-map'

export function ConditionNode({ data, selected }: NodeProps) {
    const [model, setModel] = useState<string>((data?.config as any)?.model ?? 'qwen3-0.6b')
    const [prompt, setPrompt] = useState<string>((data?.config as any)?.prompt ?? '')

    return (
        <div
            className={clsx('rounded-xl border bg-white shadow-md p-3 w-64 h-30', {
                'border-purple-700': selected,
                'border-transparent': !selected,
            })}
        >
            <div className="flex items-center mb-2">
                <div className="mr-3 bg-purple-700 text-white rounded-lg p-2 shadow-sm">
                    <ICON_MAP.condition size={14} />
                </div>
                <span className="font-bold">条件分支</span>
            </div>
            <Handle type="target" position={Position.Left} />
            <div className="flex justify-end mb-3">
                <span className="font-bold text-zinc-500 text-sm">是</span>
                <Handle type="source" position={Position.Right} id="true" />
            </div>
            <div className="flex justify-end">
                <span className="font-bold text-zinc-500 text-sm">否</span>
                <Handle type="source" position={Position.Right} id="false" handleClassName="translate-y-8" />
            </div>
        </div>
    )
}
