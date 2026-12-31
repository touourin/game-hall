# 双仓发布操作手册

适用于单台 Linux 主机、一个应用进程、Redis 7.4 AOF、MySQL 8.4 和 HTTPS Compose。每个应用实例和离线校验容器都要挂载同一宿主机的 `logs` 目录来互斥。部署程序只替换应用，数据库、Redis、Caddy 和数据卷保持原位。首发与每次切换都有短暂的连接重建窗口。

## 1. 记录基线

在受控主机上记录运行容器 ID、镜像 ID、两个提交、注册表、数据库当前 revision、Redis 活动批次和 Compose 文件。核对原镜像仍在本机、静态文件齐全、能隔离加载插件。不要拷贝生产数据。不要输出 `.env` 或完整容器环境。保护两仓 main，要求通过 PR 合并并禁止历史改写。对发布工作流、部署脚本、Dockerfile 和插件变更进行审查。

## 2. 配置两仓

1. 主仓配置 `RELEASE_APP_LOGIN` 为通知 App 的完整机器人登录名，含 `[bot]`。管理员先建立私有 `ghcr.io/touourin/game-hall` 包，可用仅含空白占位文件的初始镜像，授权主仓 Actions 读写包。确认私有后设置主仓变量 `RELEASE_PRIVATE_PACKAGE=ghcr.io/touourin/game-hall`。发布任务会再次核验可见性。不要上传镜像到公开工件或公共缓存。
2. 先合并主仓工作流。给专用 GitHub App 仅主仓 Actions 写权限，安装范围限定主仓。社区仓创建只允许 main 的环境 `release-notify`，配置变量 `RELEASE_APP_ID` 和密钥 `RELEASE_APP_PRIVATE_KEY`，再合并社区通知。无需在 GitHub 存放 SSH 私钥。参阅 [GitHub 工作流触发](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event) 和 [GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)。
3. 核对主仓两次运行。PR 只在临时 runner 测试。合并构建验证两仓 PR 和提交，按完整 SHA 检出社区目录，构建 Linux amd64 镜像。`release.json` 记录运行编号、两仓 SHA、插件、迁移版本和镜像摘要。服务器从成功的首次运行取得工件并校验摘要，不信任可变标签或用户指定的版本。相同组合只登记一次。过期社区通知、分叉、旧版本和未合并提交不得上线。
4. 工作流文件取自主机安装时审查过的版本。若以后修改工作流，必须在主机同步审核后的信任文件。历史构建不应通过换名或重跑取得授权。若首次运行失败，排除配置问题后通过后续修复 PR 产生新的合并事件。

## 3. 主机预取

在前一批通过后，将已审查的发布脚本、`backend/app/frontend_assets.py`、`.github/workflows` 和对应 Compose 文件安装到 root 管理的 `/opt/game-hall`。主机只用标准库 Python 3.10+ 和 Docker Compose，保留原有目录、环境与日志权限。主机不会从镜像或 GitHub 下载部署脚本来执行。

- `/etc/game-hall-release` 为 root 所有，权限 0700。由管理员安全写入两个独立的凭据，文件权限 0600。`github.token` 只读两仓内容、PR、主仓 Actions 以及成员权限查询所需的元数据。`docker/config.json` 用单独只读包账号的 `docker --config /etc/game-hall-release/docker login ghcr.io --password-stdin` 生成，使用文件 auth。验证能读取主仓指定运行及当前成员权限。不要把凭据写进仓库、终端参数或公开日志。
- 使用 `scripts/release-policy.example.json` 初始化同目录的 `policy.json`，填写 `app_login`，保留三个入口为 false。修改开关时原子替换配置文件，保留 root 权限。全局 `paused=true` 暂停预取和切换。已经进行中的切换须按日志核查，不强杀服务。
- 将两个 `scripts/game-hall-release@.*` 单元安装到 `/etc/systemd/system/`，执行 `systemctl daemon-reload`。只启用 `game-hall-release@fetch.timer`。每次最多预取一个新镜像，预留 6 GiB，下载时监测空间。systemd 降低客户端调度优先级，Docker 守护进程的网络带宽仍需实测。`events.jsonl` 记录耗时、已观测的下载字节、层数、重试和磁盘变化，不能把缓存命中或无进度数据计作真实下载。分时段核验一次完整下载和两次新层更新。
- 以下命令均在 `/opt/game-hall` 下执行。`sudo python3 -B -m scripts.releasectl status` 只查询状态。旧应用返回 `unknown` 时不可假定空闲。对照容器 ID、卷和维护标志不变。通过前不启用任何切换。GHCR 反复失败时分别排查配置、空间和网络，ACR 需单独评估。

## 4–5. 隔离验收

使用独立凭据，测试机器不得挂载生产卷。先运行后端和社区测试、前端测试与构建，再运行 `python -m scripts.release_smoke`。该脚本使用随机项目名和本地临时 MySQL、Redis，结束后销毁测试资源。`python -m pytest -q backend/tests/test_release*.py backend/tests/test_releasectl.py` 覆盖发布控制、授权、防重放、资产及故障分支。

用实际 A、B 镜像与合成房间完成 A → B → A。核对数据库、Redis v2、座位、过期时间、游戏存档、旧页面、WebSocket 和轮询。演练断电、中断、迁移失败、错误回执、锁冲突、回滚失败，以及带合成玩家的两种强制入口。单元测试和同一版本的重启不构成跨版本兼容证据。

通过演练后，在 `/var/lib/game-hall-release/compatibility/<A摘要的64位hex>-<B摘要的64位hex>.json` 写入 root 专有的兼容证明。`current` 与 `candidate` 必须分别等于账本中对应的完整六字段对象，`migration` 和 `rollback` 只能对已验证的方向填 true。结构迁移须同时具备两项证据。无证据时不会自动回退。禁止用通配证明放行所有版本。

## 6. 首次接管

前五批都通过后才允许由管理员在低峰操作。旧应用缺少排空控制，必须结合 Redis、存量连接、房间记录和在途请求多次核对。暂停预取，锁定账本中 `ready` 六字段对象到 root 专有文件 `/var/lib/game-hall-release/first.json`，确认目标无待执行的数据库变更，并保留原不可变镜像与配置。

1. 确认无受保护房间。创建 `.maintenance/enabled`，验证首页、健康接口和新 Socket.IO 握手均返回带维护响应头的 503。再次排查现存连接和写入。任何不确定都不得停旧版。原进程健康且可逆时取消本次切换。
2. 在确认无业务写入后将旧应用重启策略改为 no，使用 `docker stop --timeout -1 game-hall-app` 优雅停机，核查日志、正常退出与最终保存，不能强杀。保留原容器供检查。
3. 执行 `sudo python3 -B -m scripts.release_executor first-check /var/lib/game-hall-release/first.json`。核实原镜像、空房回执、候选和历史静态文件。首发仅支持原 schema 已匹配的版本。不要重新初始化或迁移 Redis。
4. 将 `GAME_HALL_RELEASE_IMAGE` 设为该文件的 `image` 完整摘要，在管理员 shell 运行 `docker compose -p game-hall -f compose.yaml -f compose.https.yaml -f compose.release.yaml up -d --no-deps --no-build --pull never --force-recreate app`。只启动一个实例。
5. 执行 `sudo python3 -B -m scripts.release_executor first-verify /var/lib/game-hall-release/first.json`。通过后人工撤维护，核验 HTTPS、API、静态资源、Socket.IO 和日志，再执行 `sudo python3 -B -m scripts.releasectl adopt`。该命令再次核对当前容器、数据库和公网，登记已接管版本。记录各步骤时间。失败时保留现场并保持切换开关关闭。

## 7. 分别启用

1. 恢复预取，先观察 `status`。确认实际在线序号与账本一致、旧事件无效后，设置 `automatic=true`，启用 `game-hall-release@automatic.timer`。有等待室、对局、观战或未超时座位就等待。仅浏览大厅允许切换。A 就绪时不等仍在构建的 B，B 就绪后再次判断。
2. SSH 管理员先用 `sudo python3 -B -m scripts.releasectl force --confirm-disconnect --dry-run` 测试，再启用 `ssh=true`。实际立即发布命令为 `sudo python3 -B -m scripts.releasectl force --confirm-disconnect`。**此命令会立即中断在线玩家的连接。**
3. 主仓 Actions 选择 `Request immediate release`、main，确认一次断线。先在 `github=false`、请求定时器关闭时运行 `sudo python3 -B -m scripts.releasectl requests --dry-run` 消费测试单。查 `events.jsonl` 核对实际授权与延迟。通过后设置 `github=true`，启用 `game-hall-release@requests.timer`。只认当前写权限的真人、成功的确认步骤和首次运行，120 秒内有效。请求早于开关更新、锁被占用、没有就绪版本或后到的新版本均不能继承授权。GitHub 显示成功只代表提交了请求。
4. 两仓均产生真实切换证据后再标记正式验收。按 `status` 查询线上、候选与阻塞原因。`/var/lib/game-hall-release` 下 `events.jsonl` 为请求和预取记录，`transitions.jsonl` 为切换与回退记录，`ledger.json` 为当前状态。监控剩余空间和 `.release-assets` 增长。旧资产按文件名去重，默认不删除。不要清理仍在用的资源或回退镜像。

## 故障处置

- 原状态确定、暂停前发现新房时撤销切换。最终保存未确认要保留最新进程，避免第二个写入者。维护期间离线倒计时继续。
- 迁移中断、恢复异常、写入者不明或回退失败时保留维护，暂停所有入口。先查容器 ID、镜像摘要、重启策略、日志、Redis 封存回执、数据库版本、席位与存档。若尚在原进程且处于 `sealed`，只有核对封存结果、业务数据及唯一写入者后才可对该进程执行 `python -m backend.app.release_control resume`，再复核内部状态。`failed` 需人工排障。不得删除 Redis 封存标志、恢复 v1 或降级数据库。
- 数据恢复已通过但新应用内部探针失败，且兼容证明有效时，先重新封存并停新版，只回到上一健康摘要一次。开放后公网校验失败则暂停并保护最新数据，不再用旧授权断开玩家。
- 出现 `in_progress` 或 `attention.json` 时自动切换关闭。按实际镜像和最后一次确认的回执完成人工恢复、内部验证、撤维护与公网验证。由管理员在停用定时器且持有 `/run/lock/game-hall-release.lock` 的情况下对齐账本再解除故障标记。保留失败记录和已消费请求，禁止清空状态目录重启。重新启用时从观察模式开始。
