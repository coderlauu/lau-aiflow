# 妙码 AIFlow 项目架构分析

> 从架构师视角对项目的全局分析和关键掌握点

## 📋 目录

1. [项目概览](#项目概览)
2. [架构设计](#架构设计)
3. [技术栈分析](#技术栈分析)
4. [核心领域模型](#核心领域模型)
5. [架构师应关注的关键点](#架构师应关注的关键点)
6. [架构优化建议](#架构优化建议)

---

## 项目概览

### 基本信息

- **项目名称**: miaoma-aiflow
- **项目类型**: AI 工作流平台 (AI Workflow Platform)
- **架构模式**: Monorepo (基于 pnpm workspace + Turbo)
- **核心业务**: 可视化 AI 工作流编排、知识库管理、应用发布与 API 服务

### 业务场景

这是一个 **低代码/无代码 AI 应用平台**，类似 Dify、Langflow 等产品，允许用户：

1. **可视化编排 AI 工作流** - 拖拽节点构建 AI 应用
2. **管理知识库** - 支持 RAG (检索增强生成) 应用
3. **发布应用** - 将工作流发布为 API 服务
4. **监控执行** - 追踪工作流执行历史和性能指标

---

## 架构设计

### 整体架构

```mermaid
graph TB
    subgraph "客户端层 Client Layer"
        WF[Workflow Editor<br/>工作流编辑器<br/>Next.js]
        WA[WebApp Portal<br/>用户门户<br/>Next.js]
    end
    
    subgraph "服务层 Service Layer"
        API[API Server<br/>REST API<br/>NestJS]
    end
    
    subgraph "核心引擎层 Engine Layer"
        AIE[AI Engine Package<br/>工作流引擎<br/>TypeScript]
    end
    
    subgraph "数据层 Data Layer"
        PG[(PostgreSQL<br/>业务数据)]
        QD[(Qdrant<br/>向量数据库)]
    end
    
    subgraph "外部服务 External Services"
        LLM[LLM Provider<br/>Ollama/OpenAI]
        HTTP[External HTTP APIs]
    end
    
    WF -->|调用| API
    WF -->|直接使用| AIE
    WA -->|调用| API
    API -->|使用| AIE
    API -->|读写| PG
    AIE -->|向量检索| QD
    AIE -->|调用| LLM
    AIE -->|调用| HTTP
    API -->|Prisma ORM| PG
```

### Monorepo 结构

```
miaoma-aiflow/
├── apps/                      # 应用层
│   ├── workflow/             # 🎨 工作流编辑器 (主应用)
│   ├── webapp/               # 🌐 用户门户
│   └── api-server/           # 🔌 后端 API 服务
├── packages/                 # 共享包
│   └── ai-engine/           # 🤖 AI 工作流引擎核心
├── docker/                   # 🐳 基础设施
│   └── docker-compose.yml   # PostgreSQL + Qdrant
└── 配置文件                  # 工程化配置
```

### 三层应用架构

#### 1. **Workflow** - 工作流编辑器 (3000 端口)

核心产品界面，提供完整的工作流编辑体验：

- **可视化编辑器** - 基于 `@xyflow/react` 的节点编辑器
- **节点库** - LLM、HTTP 请求、条件判断、知识库检索等
- **实时测试** - 编辑器内直接运行工作流
- **版本管理** - 工作流版本控制和发布
- **监控面板** - 执行历史、性能指标、Token 统计

**技术特点**:
- Next.js 19.2 + React 19
- Radix UI 组件库 (无头组件)
- Tailwind CSS 4 + shadcn/ui 设计系统
- TanStack Table 数据表格
- Tiptap 富文本编辑器
- React Hook Form + Zod 表单验证

#### 2. **WebApp** - 用户门户 (3001 端口)

轻量级的用户入口（可能用于登录、应用展示等）：

- Next.js 16 + React 19
- 与 workflow 共享数据库和 AI 引擎
- 相对简洁的技术栈

#### 3. **API Server** - 后端服务

基于 NestJS 的 REST API：

- **应用管理 API** - CRUD 操作
- **执行 API** - 通过 API Key 调用已发布应用
- **知识库 API** - 文档上传、处理、检索
- **用户认证** - 可能包含 JWT 认证

**技术特点**:
- NestJS 11 (企业级 Node.js 框架)
- Prisma ORM (类型安全的数据库访问)
- 依赖注入和模块化设计

---

## 技术栈分析

### 前端技术栈

| 分类 | 技术选型 | 说明 |
|------|---------|------|
| **框架** | Next.js 16-19 | React 全栈框架，支持 SSR/SSG |
| **UI 库** | Radix UI + shadcn/ui | 无头组件 + 定制设计系统 |
| **样式** | Tailwind CSS 4 | 原子化 CSS，v4 带来性能提升 |
| **状态管理** | React Hooks | 轻量级状态管理 |
| **表单** | React Hook Form + Zod | 高性能表单 + 运行时校验 |
| **可视化编辑** | @xyflow/react | 节点流程图编辑器 |
| **图表** | Recharts | 声明式图表库 |
| **拖拽** | @dnd-kit | 现代化拖拽库 |

### 后端技术栈

| 分类 | 技术选型 | 说明 |
|------|---------|------|
| **框架** | NestJS 11 | 企业级 Node.js 框架 |
| **ORM** | Prisma 7 | 类型安全的数据库 ORM |
| **数据库** | PostgreSQL 18 | 关系型数据库 |
| **向量数据库** | Qdrant | 高性能向量检索 |
| **验证** | class-validator/transformer | DTO 验证 |

### AI/ML 技术栈

| 分类 | 技术选型 | 说明 |
|------|---------|------|
| **AI 框架** | LangChain + LangGraph | 工作流编排框架 |
| **LLM 提供商** | Ollama (本地) | 支持本地大模型 |
| **嵌入模型** | qwen3-embedding:0.6b | 千问 Embedding 模型 (1024维) |
| **向量检索** | Qdrant JS Client | 向量相似度搜索 |

### 工程化工具

| 分类 | 技术选型 | 说明 |
|------|---------|------|
| **Monorepo** | pnpm workspace + Turbo | 高性能 Monorepo 方案 |
| **代码规范** | ESLint 9 + Prettier | 代码检查和格式化 |
| **Git Hooks** | Husky + lint-staged | 提交前检查 |
| **Commit** | Commitizen + cz-git | 规范化 commit 信息 |
| **拼写检查** | CSpell | 代码拼写检查 |
| **构建工具** | tsup | TypeScript 打包工具 |

---

## 核心领域模型

基于 [schema.prisma](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/workflow/prisma/schema.prisma) 分析：

### 领域划分

```mermaid
graph LR
    subgraph "用户域 User Domain"
        U[User 用户]
    end
    
    subgraph "应用域 Application Domain"
        A[App 应用]
        W[Workflow 工作流]
        PA[PublishedApp 发布版本]
        AK[ApiKey API密钥]
    end
    
    subgraph "执行域 Execution Domain"
        WE[WorkflowExecution 测试执行]
        AE[AppExecution API执行]
    end
    
    subgraph "知识库域 Knowledge Domain"
        KB[KnowledgeBase 知识库]
        D[Document 文档]
    end
    
    U --> A
    U --> KB
    A --> W
    A --> PA
    A --> AK
    A --> WE
    PA --> AE
    AK --> AE
    KB --> D
```

### 核心实体分析

#### 1. **应用生命周期模型**

```
草稿 → 测试 → 发布 → API调用
 ↓       ↓       ↓       ↓
App   Workflow PublishedApp AppExecution
```

**关键设计点**:

- **版本分离**: `Workflow` (可编辑版本) vs `PublishedApp` (不可变快照)
- **双轨执行**: 
  - `WorkflowExecution` - 编辑器内的测试运行
  - `AppExecution` - 生产环境的 API 调用
- **激活机制**: `App.activePublishedId` 指向当前生效的发布版本

#### 2. **知识库系统**

**三层架构**:
1. **KnowledgeBase** - 知识库配置 (切分、检索参数)
2. **Document** - 文档元数据和状态
3. **向量存储** - Qdrant 中的向量数据 (不在 Prisma 模型中)

**切分配置**:
- `chunkSize`: 500 字符
- `chunkOverlap`: 50 字符重叠

**检索模式**:
- `VECTOR` - 纯向量检索
- `FULLTEXT` - 全文检索
- `HYBRID` - 混合检索 (向量 + 全文)

#### 3. **API 访问控制**

```
App (1) ----< (N) ApiKey ----< (N) AppExecution
```

**安全设计**:
- 每个 App 可以有多个 API Key (便于密钥轮换)
- `keyPrefix` 字段用于前端展示 (sk-xxx...xxx)
- 支持过期时间和启用/禁用控制
- 追踪使用次数和最后使用时间

---

## 架构师应关注的关键点

### 1. 🏗️ **架构层面**

#### 1.1 分层架构

```
展示层 (Presentation Layer)
   ↓
API 层 (API Layer)
   ↓
业务逻辑层 (Business Logic Layer) ← AI Engine
   ↓
数据访问层 (Data Access Layer) ← Prisma
   ↓
基础设施层 (Infrastructure Layer) ← PostgreSQL + Qdrant
```

**关注点**:
- ✅ **关注点分离清晰** - 前后端分离，AI 引擎独立封装
- ✅ **复用性强** - AI Engine 作为 workspace 包被多个应用共享
- ⚠️ **耦合风险** - Workflow 应用直接使用 AI Engine，绕过了 API Server

#### 1.2 Monorepo 依赖关系

```
workflow ──┐
           ├──> @miaoma-aiflow/ai-engine
webapp ────┤
           │
api-server ┘
```

**优势**:
- 代码共享方便
- 类型安全 (TypeScript 类型在包之间传递)
- 统一的构建和发布流程

**风险**:
- 包之间循环依赖
- 版本管理复杂度

#### 1.3 数据一致性

**多数据库架构**:
- **PostgreSQL** - 业务数据 (应用、用户、执行记录)
- **Qdrant** - 向量数据 (知识库嵌入向量)

**一致性挑战**:
- 文档删除时如何保证 PostgreSQL 和 Qdrant 数据同步？
- 当前是否有事务补偿机制？

**建议**:
- 引入 **Saga 模式** 或 **两阶段提交**
- 使用 **消息队列** (如 BullMQ) 确保最终一致性

---

### 2. 🔐 **安全层面**

#### 2.1 认证与授权

**当前架构推断**:
- 用户认证: 可能基于 JWT (workflow 使用了 `jsonwebtoken`)
- API 认证: 基于 `ApiKey` 模型
- 密码加密: `bcryptjs`

**关注点**:
- 是否实现了 **RBAC (基于角色的访问控制)**？
- API Key 的生成算法是否安全？
- 敏感操作是否有审计日志？

#### 2.2 数据隔离

```typescript
// 所有核心模型都有 userId 或关联到 User
model App {
  userId  String
  user    User @relation(fields: [userId], references: [id])
}
```

**优势**: 天然的多租户隔离

**风险**: 需要在每个查询中确保过滤 userId，防止越权访问

---

### 3. 📊 **性能层面**

#### 3.1 数据库索引

**已有索引分析**:
```prisma
@@index([userId])         // 用户查询
@@index([appId])          // 应用关联查询
@@index([status])         // 状态过滤
@@index([startedAt])      // 时间排序
```

**优化建议**:
- 为高频查询添加 **复合索引**
  ```prisma
  @@index([userId, status])       // 用户 + 状态查询
  @@index([appId, createdAt])     // 应用 + 时间排序
  ```

#### 3.2 工作流执行性能

**潜在瓶颈**:
1. **LLM 调用延迟** - 大模型推理可能耗时数秒
2. **向量检索** - 大规模向量库的检索性能
3. **HTTP 节点** - 外部 API 调用延迟

**优化策略**:
- **并发执行** - LangGraph 的并行节点能力
- **缓存机制** - LLM 响应缓存、向量检索结果缓存
- **流式输出** - 支持 SSE (Server-Sent Events) 实时返回结果
- **超时控制** - 设置合理的超时和重试机制

#### 3.3 知识库性能

**当前配置**:
- 嵌入维度: 1024
- topK: 5
- 相似度阈值: 0.2

**关注点**:
- 大规模文档 (10万+) 下的检索性能
- 是否需要引入 **ANN 索引** (HNSW)？
- 文档更新时的重新索引成本

---

### 4. 🧩 **可扩展性层面**

#### 4.1 节点扩展机制

**AI Engine 的节点注册系统**:
```typescript
export {
    NodeRegistry,
    createNodeRegistry,
    createDefaultRegistry,
    BaseNodeExecutor,
    StartExecutor, LLMExecutor, HTTPExecutor,
    ConditionExecutor, EndExecutor,
} from './nodes'
```

**设计模式**: 
- **注册表模式** (Registry Pattern)
- **策略模式** (Strategy Pattern) - 每个节点是独立的执行策略

**扩展难度**: ⭐⭐ (中等)
- 添加新节点需要:
  1. 实现 `BaseNodeExecutor`
  2. 注册到 `NodeRegistry`
  3. 前端添加对应的节点 UI

#### 4.2 LLM 提供商扩展

**当前支持**: Ollama (本地)

**扩展路径**:
- LangChain 本身支持多种提供商 (OpenAI, Anthropic, Azure)
- 需要在 AI Engine 中抽象 **Provider 层**

**建议架构**:
```typescript
interface LLMProvider {
  chat(messages: Message[]): Promise<string>
  embed(text: string): Promise<number[]>
}

class OllamaProvider implements LLMProvider { ... }
class OpenAIProvider implements LLMProvider { ... }
```

---

### 5. 🔄 **可靠性层面**

#### 5.1 工作流容错

**执行状态管理**:
```prisma
enum ExecutionStatus {
  RUNNING
  SUCCESS
  ERROR
}
```

**关注点**:
- 节点执行失败后如何处理？
  - 是否支持 **重试机制**？
  - 是否支持 **降级策略**？
- 长时间运行的工作流如何处理？
  - **超时控制**
  - **断点续传**

#### 5.2 数据一致性保障

**双数据库同步风险**:

**场景**: 删除知识库文档
```typescript
// 1. 删除 PostgreSQL 记录
await prisma.document.delete({ where: { id } })

// 2. 删除 Qdrant 向量 ← 如果这一步失败怎么办？
await qdrant.delete({ collectionName, filter: { documentId: id } })
```

**解决方案**:
- **软删除** - 先标记为已删除，异步清理
- **消息队列** - 通过队列保证最终一致性
- **定期同步任务** - 检测并修复不一致数据

---

### 6. 📈 **可观测性层面**

#### 6.1 执行追踪

**已有字段**:
```prisma
model WorkflowExecution {
  executionId  String   @unique
  duration     Int?     // 执行耗时
  totalTokens  Int      // Token 消耗
  nodeTraces   Json?    // 节点执行详情
}
```

**建议增强**:
- **分布式追踪** - 引入 OpenTelemetry
- **日志聚合** - 集中式日志管理 (如 ELK)
- **告警系统** - 失败率、延迟异常告警

#### 6.2 监控指标

**关键指标**:
- **业务指标**: 应用数、执行次数、用户活跃度
- **性能指标**: P50/P90/P99 延迟、吞吐量
- **成本指标**: Token 消耗、API 调用次数

---

### 7. 🚀 **部署与运维层面**

#### 7.1 容器化部署

**当前状态**:
- ✅ 基础设施容器化 (PostgreSQL, Qdrant)
- ❓ 应用层是否容器化？

**完整部署架构建议**:
```yaml
services:
  workflow:
    image: miaoma-aiflow/workflow:latest
    ports: ["3000:3000"]
  
  webapp:
    image: miaoma-aiflow/webapp:latest
    ports: ["3001:3001"]
  
  api-server:
    image: miaoma-aiflow/api-server:latest
    ports: ["4000:4000"]
  
  postgres: ...
  qdrant: ...
  
  nginx:  # 反向代理和负载均衡
    ...
```

#### 7.2 环境管理

**配置文件**:
- [.env](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/workflow/.env) - 本地开发
- [.env.local](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/workflow/.env.local) - 本地覆盖

**建议**:
- 使用 **环境变量管理工具** (如 dotenv-vault)
- 区分开发/测试/生产环境
- 敏感信息使用 **密钥管理服务** (如 AWS Secrets Manager)

#### 7.3 扩展性

**水平扩展能力**:
- ✅ 前端应用: 无状态，易扩展
- ⚠️ API Server: 需要处理并发请求，建议添加 **Redis** 做会话存储
- ⚠️ AI Engine: LLM 调用有状态，需要 **任务队列** 解耦

**建议架构**:
```
客户端 → Nginx (负载均衡) → [API Server 实例 1, 2, 3, ...]
                                    ↓
                          Redis + BullMQ (任务队列)
                                    ↓
                          [Worker 实例 1, 2, 3, ...]
                                    ↓
                          PostgreSQL + Qdrant
```

---

## 架构优化建议

### 短期优化 (1-3个月)

#### 1. **完善安全机制**

- [ ] 实现 **RBAC** 权限系统
- [ ] 添加 **审计日志** (谁在何时做了什么)
- [ ] API 接口 **速率限制** (防止滥用)
- [ ] **输入验证** 强化 (防止 SQL 注入、XSS)

#### 2. **性能优化**

- [ ] 添加 **数据库复合索引**
- [ ] 引入 **Redis 缓存** (热点数据、LLM 响应)
- [ ] 实现 **分页查询** (避免一次性加载大量数据)
- [ ] 优化 **前端包体积** (代码分割、懒加载)

#### 3. **可靠性增强**

- [ ] 实现 **节点重试机制**
- [ ] 添加 **超时控制**
- [ ] 双数据库 **一致性保障** (消息队列)
- [ ] 完善 **错误处理和用户提示**

---

### 中期优化 (3-6个月)

#### 1. **架构重构**

**目标**: 从单体向微服务演进

```
当前架构:
workflow → api-server → AI Engine

建议架构:
workflow → API Gateway → [应用服务, 知识库服务, 执行服务]
                            ↓
                       消息队列 (RabbitMQ/Kafka)
                            ↓
                       异步执行 Worker
```

**优势**:
- 服务独立扩展
- 故障隔离
- 技术栈灵活

#### 2. **任务队列系统**

**引入 BullMQ**:
```typescript
// 异步执行工作流
await executionQueue.add('execute-workflow', {
  appId, inputs, userId
})

// Worker 处理
executionWorker.process('execute-workflow', async (job) => {
  const { appId, inputs } = job.data
  return await aiEngine.execute(appId, inputs)
})
```

**收益**:
- 长时间任务不阻塞 API
- 支持优先级队列
- 失败自动重试

#### 3. **可观测性建设**

- [ ] 引入 **OpenTelemetry** (分布式追踪)
- [ ] 部署 **Prometheus + Grafana** (监控大盘)
- [ ] 集成 **Sentry** (错误追踪)
- [ ] 实现 **健康检查端点** (`/health`, `/ready`)

---

### 长期规划 (6-12个月)

#### 1. **多租户架构**

**当前**: 数据库级隔离 (通过 userId)

**演进方向**:
- **Schema 级隔离** - 每个租户独立 schema
- **数据库级隔离** - 大客户独立数据库
- **集群级隔离** - 超大客户独立部署

#### 2. **国际化与本地化**

- [ ] 前端多语言支持 (i18n)
- [ ] 时区处理
- [ ] 多地域部署 (CDN + 边缘计算)

#### 3. **AI 能力增强**

- [ ] 支持 **多模态** (图像、音频)
- [ ] **模型微调** 能力
- [ ] **Agent 系统** (自主决策、工具调用)
- [ ] **知识图谱** 集成

---

## 总结：架构师关注矩阵

| 维度 | 当前状态 | 优先级 | 行动建议 |
|------|---------|--------|---------|
| **架构清晰度** | ⭐⭐⭐⭐ | - | 分层清晰，保持现状 |
| **安全性** | ⭐⭐⭐ | 🔥 高 | 完善 RBAC、审计、速率限制 |
| **性能** | ⭐⭐⭐ | 🔥 高 | 引入缓存、优化索引 |
| **可靠性** | ⭐⭐ | 🔥 高 | 重试机制、数据一致性 |
| **可扩展性** | ⭐⭐⭐ | 中 | 考虑微服务架构 |
| **可观测性** | ⭐⭐ | 🔥 高 | 追踪、监控、告警 |
| **开发体验** | ⭐⭐⭐⭐ | - | Monorepo 很好，保持 |
| **运维友好** | ⭐⭐⭐ | 中 | 完善容器化部署 |

---

## 关键文件清单

作为架构师，应重点关注以下文件：

### 核心配置

- [package.json](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/package.json) - Monorepo 配置
- [turbo.json](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/turbo.json) - 构建流程
- [pnpm-workspace.yaml](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/pnpm-workspace.yaml) - 工作区配置

### 数据模型

- [schema.prisma](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/workflow/prisma/schema.prisma) - 核心数据模型

### 基础设施

- [docker-compose.yml](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/docker/docker-compose.yml) - 基础服务

### 核心引擎

- [AI Engine 入口](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/packages/ai-engine/src/index.ts) - AI 引擎导出

### 应用配置

- [workflow/package.json](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/workflow/package.json)
- [api-server/package.json](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/apps/api-server/package.json)
- [ai-engine/package.json](file:///d:/Users/liuqiang/Downloads/miaoma-aiflow/packages/ai-engine/package.json)

---

> **结语**: 这是一个**设计良好的现代化 AI 应用平台**，采用了主流的技术栈和架构模式。从架构师角度看，当前最需要关注的是 **安全性、可靠性和可观测性** 三个方面的完善。随着业务增长，可以逐步向微服务架构演进。
