# 拼友圈 PinFriends

微信原生小程序与 Java 21 / Spring Boot 模块化单体。当前工程提供本地开发环境、连接检测页和后端健康检查。登录、拼组、审核等业务接口待各模块实现。

## 仓库结构
```
PinFriends/
├── .github/workflows/   # CI 自动构建与测试
├── docs/                # 原有文档
├── frontend/            # 微信原生小程序 + TypeScript
├── backend/
│   ├── app/             # 唯一启动入口
│   ├── common/          # 公共模块
│   ├── user/            # 用户与个人空间
│   ├── group/           # 拼组事项
│   ├── collaboration/   # 协作管理
│   ├── chat/            # 沟通与通知
│   ├── review/          # 平台管理与审核
│   ├── credit/          # 信誉管理
│   ├── Dockerfile
│   └── pom.xml
├── deploy/              # Docker Compose、Nginx
├── scripts/             # 环境初始化及服务检测
├── .env.example
├── .gitignore
├── .editorconfig
└── README.md
```

## 本地启动

需要 JDK 21、Node.js 20 或 22、Docker Compose v2.24 以上及微信开发者工具。将 JAVA_HOME 指向 JDK 21。Maven 由 Wrapper 下载。以下命令在仓库根目录执行。

### 1. 初始化

```sh
node scripts/init-env.mjs
cd frontend
npm ci
npm run typecheck
cd ..
```

初始化脚本按 .env.example 生成随机本地密码并保存在 .env。重复执行保留已有值。请勿提交 .env。已初始化的数据卷会保留原密码，修改文件时需同步调整服务账号。

### 2. 构建并启动双实例

Windows PowerShell

```powershell
.\backend\mvnw.cmd -B -ntp -f backend/pom.xml clean verify
```

macOS / Linux

```sh
sh backend/mvnw -B -ntp -f backend/pom.xml clean verify
```

构建成功后执行

```sh
docker compose --env-file .env -f deploy/docker-compose.yml --profile full up -d --build --wait --wait-timeout 180
node scripts/smoke.mjs
```

Nginx 在 127.0.0.1:8080 转发至两个应用实例。/api/v1/health 检查应用响应，/actuator/health 检查 PostgreSQL、Redis、RabbitMQ、MinIO 等依赖。其余业务路径默认拒绝访问。修改 Java 代码后重新构建 JAR 并执行上述启动命令。

### 3. 导入小程序

微信开发者工具导入 frontend 目录，以测试模式打开。工程使用 TypeScript 编译插件和本地测试 AppID。单击首页“检测连接”请求本机服务。后端未启动时页面仍可打开。真机调试需换成可访问的服务地址及项目 AppID。

### 4. 停止环境或切换到 IDE 调试

```sh
docker compose --env-file .env -f deploy/docker-compose.yml --profile full down
```

此操作保留数据卷。仅启动中间件并在本机运行单个后端实例时，先停止双实例环境，然后在根目录执行

```sh
docker compose --env-file .env -f deploy/docker-compose.yml up -d
java -jar backend/app/target/pinfriends.jar
```

也可在 IDE 导入 backend/pom.xml，使用 JDK 21 运行 PinFriendsApplication，工作目录设为仓库根目录以读取 .env。首次启动等待 RabbitMQ 就绪后再执行检测。

| 本地服务 | 端口 | 凭据 |
|---|---|---|
| PostgreSQL | 5432 | 库名与用户名 pinfriends，DB_PASSWORD |
| Redis | 6379 | REDIS_PASSWORD |
| RabbitMQ | 5672，管理端 15672 | pinfriends，MQ_PASSWORD |
| MinIO | 9000，控制台 9001 | pinfriends，STORAGE_PASSWORD |

本地端口仅绑定 IPv4 回环地址。本配置仅用于开发，使用 HTTP、测试域名设置和本地存储管理账号。公网环境需要可信 TLS 证书、HTTPS/WSS、合法域名校验及最小权限的对象存储账号。

## 模块约定

| 目录 | 职责 | 可直接调用的业务模块 |
|---|---|---|
| backend/app | 唯一启动入口、配置与应用测试 | 装配全部模块 |
| backend/common | 公共类型、基础依赖 | 无 |
| backend/user | 用户与个人空间 | review |
| backend/group | 拼组事项 | review、credit |
| backend/collaboration | 协作管理 | group、chat、credit |
| backend/chat | 沟通与通知 | review |
| backend/review | 平台管理与审核 | credit |
| backend/credit | 信誉管理 | 无 |

业务模块统一使用 com.pinfriends 包前缀。controller 接收请求，service 负责业务和事务，mapper 访问数据库，entity 存放实体，dto、vo 与 enums 存放传输对象、视图对象及枚举。跨模块通过目标模块的 api 包调用公开业务接口，禁止直接调用其他模块的 Controller 或 Mapper。表格约定直接依赖，Maven 传递依赖本身不会强制包级隔离。

frontend/miniprogram 下 pages 存放页面，components 存放公共组件，api 封装网络访问，models 定义类型，services、utils 和 assets 分别放业务逻辑、工具与静态资源。Java 类使用大驼峰，方法、属性和 TypeScript 变量使用小驼峰。缩进遵循 .editorconfig。

## 协作与验证

建议从 main 建立 feat/<主题>、fix/<主题> 或 docs/<主题> 分支，提交采用 feat、fix、docs、test 或 chore 前缀。PR 注明关联 issue、修改范围及本地验证结果。CI 执行 TypeScript 检查、Maven 测试、双实例构建和健康检查。

[技术栈与部署方案](docs/概要设计规约/拼友圈_技术栈与部署方案.md) · [项目规约](docs/)
