import { FlowEditor } from './editor'

export const Flow = () => {
    return (
        <div className="h-[calc(100vh-var(--header-height))] w-full">
            <FlowEditor />
        </div>
    )
}
