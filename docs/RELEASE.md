# 双仓发布操作手册

适用于单台 Linux 主机、一个应用进程、Redis 7.4 AOF、MySQL 8.4 和 HTTPS Compose。每个应用实例和离线校验容器都要挂载同一宿主机的 `logs` 目录来互斥。部署程序只替换应用，数据库、Redis、Caddy 和数据卷保持原位。首发与每次切换都有短暂的连接重建窗口。

## 1. 记录基线

在受控主机上记录运行容器 ID、镜像 ID、两个提交、注册表、数据库当前 revision、Redis 活动批次和 Compose 文件。核对原镜像仍在本机、静态文件齐全、能隔离加载插件。不要拷贝生产数据。不要输出 `.env` 或完整容器环境。保护两仓 main，要求通过 PR 合并并禁止历史改写。对发布工作流、部署脚本、Dockerfile 和插件变更进行审查。

## 2. 两仓合并事件

两个公开仓库使用相同的 `.github/workflows/release.yml`。PR 只测试，合并到 main 后，GitHub Actions 固定两仓提交、验证合并记录，运行后端、社区、前端和临时数据库上的合成房间测试。只有独立通知作业能获取 GitHub OIDC 身份令牌。它不检出代码，向 `https://departedspirit.com/_deploy/notify` 提交空请求，令牌放在 Authorization 头。不要记录请求头或令牌。

Caddy 通过只读挂载中的 Unix 套接字将请求转给无特权接收器。202 表示收到通知，200 表示重复。两者都不能作为上线成功的证明。主机独立复核签名、仓库 ID、main、工作流版本、事件、运行编号及成功测试的两仓 SHA。只接受首次运行。公开 API 的限额或网络故障可能阻止发布，应检查服务器事件。更改工作流、Dockerfile、.dockerignore、部署脚本或 Compose 部署参数时，需要管理员同步审查后的宿主机文件。安装目录不随普通应用发布更新，线上版本以账本和镜像标签为准。

## 3. 主机和事件队列

在 Ubuntu 主机准备 Docker Compose、支持 --resource 的 Buildx、Git、Python 3.10+ 和 python3-cryptography。由 root 管理 /opt/game-hall 及两仓的本地 Git 缓存。生产设置继承 .env 中三个 AI 开关。为 game-hall-notify 创建无登录系统账号，仅允许写入 .maintenance/notify 与 /var/lib/game-hall-notify 下的 inbox、seen 三个私有子目录。父目录归 root。将 scripts/game-hall-notify.service、game-hall-release@.service 和三个 game-hall-*.path 单元安装到 /etc/systemd/system。创建 root 私有的 /etc/game-hall-release 和 /var/lib/game-hall-release 及其 requests、queue、failed、compatibility 目录。

以 scripts/release-policy.example.json 初始化 /etc/game-hall-release/policy.json，权限 0600。先启动通知服务、game-hall-ingest.path 和 game-hall-build.path，验证 Caddy 配置后热加载。验证空的未授权 POST 返回 403。主机不向 GitHub 定时查询更新。收到通知后在临时目录分别检出固定提交，复用 Git 对象和 Docker 缓存，构建时不挂载生产数据。离线校验后按本地镜像 ID 标记，切换过程不再构建或拉取。保留至少 6 GiB 可用空间。检查 events.jsonl 与 failed/，在修复网络等问题后管理员可将已验证的失败构建请求移回 queue/ 重试。不要重放强制发布请求。

## 4–5. 隔离验收

使用独立凭据，测试机器不得挂载生产卷。先运行后端和社区测试、前端测试与构建，再运行 `python -m scripts.release_smoke`。该脚本使用随机项目名和本地临时 MySQL、Redis，结束后销毁测试资源。`python -m pytest -q backend/tests/test_release*.py backend/tests/test_releasectl.py` 覆盖发布控制、授权、防重放、资产及故障分支。

用实际 A、B 镜像与合成房间完成 A → B → A。核对数据库、Redis v2、座位、过期时间、游戏存档、旧页面、WebSocket 和轮询。演练断电、中断、迁移失败、错误回执、锁冲突、回滚失败，以及带合成玩家的两种强制入口。单元测试和同一版本的重启不构成跨版本兼容证据。

通过演练后，在 `/var/lib/game-hall-release/compatibility/<A摘要的64位hex>-<B摘要的64位hex>.json` 写入 root 专有的兼容证明。`current` 与 `candidate` 必须分别等于账本中对应的完整六字段对象，`migration` 和 `rollback` 只能对已验证的方向填 true。结构迁移须同时具备两项证据。无证据时不会自动回退。禁止用通配证明放行所有版本。

## 6. 首次接管

旧应用缺少排空控制，必须结合 Redis、存量连接、房间记录和在途请求多次核对。等当前构建完成，锁定账本中 `ready` 六字段对象到 root 专有文件 `/var/lib/game-hall-release/first.json`，确认目标无待执行的数据库变更，并保留原不可变镜像与配置。

1. 确认无受保护房间。创建 `.maintenance/enabled`，验证首页、健康接口和新 Socket.IO 握手均返回带维护响应头的 503。再次排查现存连接和写入。任何不确定都不得停旧版。原进程健康且可逆时取消本次切换。
2. 在确认无业务写入后将旧应用重启策略改为 no，使用 `docker stop --timeout -1 game-hall-app` 优雅停机，核查日志、正常退出与最终保存，不能强杀。保留原容器供检查。
3. 执行 `sudo python3 -B -m scripts.release_executor first-check /var/lib/game-hall-release/first.json`。核实原镜像、空房回执、候选和历史静态文件。首发仅支持原 schema 已匹配的版本。不要重新初始化或迁移 Redis。
4. 将 `GAME_HALL_RELEASE_IMAGE` 设为该文件的 `image` 本地标签，在管理员 shell 运行 `docker compose -p game-hall -f compose.yaml -f compose.https.yaml -f compose.release.yaml up -d --no-deps --no-build --pull never --force-recreate app`。只启动一个实例。
5. 执行 `sudo python3 -B -m scripts.release_executor first-verify /var/lib/game-hall-release/first.json`。通过后人工撤维护，核验 HTTPS、API、静态资源、Socket.IO 和日志，再执行 `sudo python3 -B -m scripts.releasectl adopt`。该命令再次核对当前容器、数据库和公网，登记已接管版本。记录各步骤时间。失败时保留现场并保持切换开关关闭。

## 7. 启用和日常操作

首次接管成功后用 root 权限原子更新 policy.json，使 automatic、ssh、github 为 true，paused 为 false。启用 game-hall-automatic.path 和开机执行一次的 game-hall-release@automatic.service。

每个就绪版本只自动尝试一次。有受保护房间、座位或观战连接，无法确认房间状态，或发布锁已被占用时，立即跳过本次发布。只有大厅用户时允许切换。切换前复检发现新房间也会取消切换。程序不会轮询等待空房。

自动尝试前会创建 `/var/lib/game-hall-release/requests/automatic-<版本号>`。即使服务重启、策略改变或账本更新，也不会再次自动尝试同一版本。若版本仍处于就绪状态，`status` 的 `decision` 显示 `manual_only`，可在 `events.jsonl` 查看跳过原因。管理员可以稍后手动执行 `deploy`，也可以等下一个版本就绪后自动尝试。不要删除尝试记录来触发重试。

切换前再次验证来源、旧应用、资源和数据库版本。兼容性未确认时不执行迁移或自动回滚。切换后恢复校验失败会保持维护，检查 transitions.jsonl、attention.json、Redis 封存状态和运行容器，禁止盲目重试。

在 /opt/game-hall 目录执行以下命令。

```bash
sudo python3 -B -m scripts.releasectl status
sudo python3 -B -m scripts.releasectl deploy --dry-run
sudo python3 -B -m scripts.releasectl deploy
```

deploy 仅尝试切换最新就绪版本，遵守房间保护。暂停发布时将 paused 设为 true，已有切换不能强杀。接管后旧 restart.py 入口会阻止绕过房间保护。

立即强制发布会中断在线玩家的连接。仅在明确接受中断时执行 `sudo python3 -B -m scripts.releasectl force --confirm-disconnect`，或由主仓库写入成员在 main 的 Request immediate release 工作流勾选确认。强制请求不指定版本、不等待未来构建、不能跳过数据校验或解除维护，120 秒过期。同一个请求只能执行一次。
