import { NodeProps, Position } from '@xyflow/react'
import clsx from 'clsx'
import React from 'react'

import { Handle } from '../handle'
import { ICON_MAP } from '../icon-map'

export function EndNode({ data, selected }: NodeProps) {
    return (
        <div
            className={clsx('rounded-xl border bg-white shadow-md px-3 py-2 w-48', {
                'border-orange-500': selected,
                'border-transparent': !selected,
            })}
        >
            <div className="flex items-center">
                <div className="mr-3 bg-orange-500 text-white rounded-lg p-2 shadow-sm">
                    <ICON_MAP.end size={14} />
                </div>
                <span className="font-bold">结束</span>
            </div>
            <Handle type="target" position={Position.Left} />
        </div>
    )
}
