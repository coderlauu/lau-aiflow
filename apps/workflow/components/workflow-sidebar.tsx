'use client'

import { ActivityIcon, CodeIcon, FileTextIcon, LayoutDashboardIcon, SettingsIcon } from 'lucide-react'
import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'

import { Button } from '@/components/ui/button'

import { Separator } from './ui/separator'

const menuItems = [
    { title: '编排', url: 'workflow', icon: LayoutDashboardIcon },
    { title: '访问 API', url: 'api', icon: CodeIcon },
    { title: '日志', url: 'logs', icon: FileTextIcon },
    { title: '监测', url: 'monitoring', icon: ActivityIcon },
]

export function WorkflowSidebar() {
    const pathname = usePathname()
    const params = useParams()
    const appId = params.id as string

    const isActive = (url: string) => pathname.includes(`/${url}`)

    return (
        <aside className="w-[220px] bg-white flex flex-col shrink-0">
            {/* 应用信息 */}
            <div className="p-3">
                <div className="flex items-center justify-between mb-2">
                    {/* 应用图标 */}
                    <div className="w-10 h-10 rounded-md bg-linear-to-br from-cyan-400 to-blue-500 flex items-center justify-center">
                        <span className="text-xl">🤖</span>
                    </div>
                    {/* 设置按钮 */}
                    <Button variant="ghost" size="icon" className="w-7 h-7 text-muted-foreground">
                        <SettingsIcon size={16} />
                    </Button>
                </div>
                {/* 应用名称 */}
                <h2 className="font-semibold text-sm truncate">miaoma-aiflow-demo</h2>
                <p className="text-xs text-muted-foreground">工作流</p>
            </div>

            <Separator className="my-2 bg-muted-foreground/10" />

            {/* 导航菜单 */}
            <nav className="flex-1 p-2">
                <ul className="space-y-1">
                    {menuItems.map(item => {
                        const active = isActive(item.url)
                        return (
                            <li key={item.url}>
                                <Link href={`/app/${appId}/${item.url}`}>
                                    <Button
                                        variant={active ? 'secondary' : 'ghost'}
                                        className={`w-full justify-start h-9 ${
                                            active ? 'bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium' : 'text-muted-foreground'
                                        }`}
                                    >
                                        <item.icon size={16} />
                                        {item.title}
                                    </Button>
                                </Link>
                            </li>
                        )
                    })}
                </ul>
            </nav>
        </aside>
    )
}
