# 部署与服务重启脚本

已接入双仓发布的主机请使用[镜像发布与应急操作](../docs/RELEASE.md)。接管后旧重启脚本会拒绝操作，防止跳过房间保护或覆盖已验证的镜像。

`restart.py` 使用 Docker Compose 部署或重启游戏大厅。它会根据脚本自身的位置寻找仓库根目录，不依赖固定目录名；推荐把仓库放在本机的 `game-hall` 目录和服务器的 `/opt/game-hall`。

只需要重启当前应用容器时，使用轻量模式：

```bash
python3 scripts/restart.py --restart-only
```

该模式不会拉取代码、构建镜像、运行数据库迁移或执行插件发布校验，也会显式跳过 MySQL 和 Redis 等依赖服务；它使用现有镜像重建 `app` 以及当前启用的 HTTPS 入口，使 `.env` 中的端口或 HTTPS 开关立即生效，然后等待健康检查。适合不涉及代码更新的日常服务重启和入口配置切换。

从另一台电脑轻量重启服务器：

```bash
ssh root@SERVER_IP 'cd /opt/game-hall && python3 scripts/restart.py --restart-only'
```

## HTTP 与 HTTPS 开关

默认配置保持原来的 HTTP 直连方式：

```dotenv
HTTPS_ENABLED=0
GAME_HALL_PORT=10618
```

启用 HTTPS 时只需在服务器 `.env` 中配置：

```dotenv
HTTPS_ENABLED=1
COMPOSE_FILE=compose.yaml:compose.https.yaml
HTTPS_DOMAIN=departedspirit.com
HTTPS_BACKEND_PORT=10618
```

随后正常运行 `python3 scripts/restart.py`；如果代码和镜像已经是最新版本，也可以运行
`python3 scripts/restart.py --restart-only`。脚本会选择 `compose.https.yaml`，把应用
限制在 `127.0.0.1:HTTPS_BACKEND_PORT`，并让 Caddy 独占公网 `80/443`。
Caddy 会自动签发、续期证书并将 HTTP 重定向到 HTTPS，证书保存在独立 Docker
volume 中，应用重建不会丢失；反向代理直接连接 Compose 内的 `app:8000`，因此
Socket.IO/WebSocket 无需额外配置。

生产机通过 `COMPOSE_FILE` 让默认 Compose 和部署脚本使用同一组文件。用
`docker compose config --services` 检查是否包含 `caddy`。切回开发用的 HTTP
时移除该变量，恢复默认加载 `compose.override.yaml`。脚本在部署前检查两者是否一致。

HTTPS 维护时在项目目录执行 `mkdir -p .maintenance && touch .maintenance/enabled`。
先确认首页、接口和新实时连接均返回带 `X-Game-Hall-Maintenance: 1` 的 503。
已建立的连接需要单独排空并停止旧应用。代理不依赖应用启动，低内存构建期间保持运行。
在本机检查应用健康、房间与席位，确认允许开放后才移除标记文件。重启代理不会解除维护。

启用前必须让 `HTTPS_DOMAIN` 的 DNS 记录指向服务器，并在云安全组中放行 TCP
`80` 和 `443`。`HTTPS_DOMAIN` 只能填写域名，不能包含 `https://`、路径、端口、
通配符或 IP；`HTTPS_BACKEND_PORT` 默认 `10618`，且不能使用 `80` 或 `443`。

将 `HTTPS_ENABLED` 改回 `0` 后再次运行脚本，会删除 Caddy 运行容器并恢复
`GAME_HALL_PORT` 的 HTTP 直连；已签发证书的 volume 会保留，重新启用时可以复用。
切换前脚本会完成 Compose 和 Caddy 配置预检；切换后若容器、证书或代理健康检查
失败，会尽力恢复切换前实际运行的入口和端口。

## 应用运行用户

仅 `app` 服务使用 `10001:10001`。在 Linux 上首次切换前，检查 `logs` 是项目内的真实目录，
当前日志为单链接普通文件。应用停写后调整目录和已存在的 `app.log`、`error.log` 的属主。
不递归修改历史文件、源码、数据库目录或宿主机账号。

```bash
sudo install -d -o 10001 -g 10001 -m 0750 logs
for file in logs/app.log logs/error.log; do
  if test -f "$file" && ! test -L "$file" && test "$(stat -c %h "$file")" = 1; then
    sudo chown 10001:10001 "$file"
  fi
done
docker compose run --rm --no-deps app sh -ec 'test "$(id -u)" = 10001 && test -w "$LOG_DIR"'
```

社区插件和子进程与应用共享权限。启动后用 `docker compose exec app id` 核对运行用户，
并确认日志追加与轮转、社区游戏、AI 和双人存档均可用。

## Redis 房间迁移

只在从 v1 整体快照升级到 v2 时执行一次。新版仅从 `game-hall:room-state:v2` 读取房间。
该哈希中每间房独占一个字段，`@batch` 记录来源版本、批次和计时起点，`@active` 保存已核验
的房间清单和内容摘要。独立的切换记录用于识别已启用过 v2 的实例。原 v1 保持原样，
不会随玩家操作继续更新。Redis 必须是受信任的私有实例，严禁导入来源不明的 pickle 数据。

1. 在安装开发依赖、Docker 和匹配插件的隔离环境运行
   `.venv/bin/python scripts/test_room_migration.py`。脚本只使用临时容器和合成房间。
   预先构建并验证候选镜像，确认插件提交与旧服务相同，Redis 和磁盘可同时容纳两种格式。
   预先记录旧服务的完整主仓提交为 `SOURCE_REVISION`，插件提交为 `PLUGIN_REVISION`。
2. 按上文启用维护页，核对首页、API 和新 Socket.IO 请求，再排空现有连接。
   保留 MySQL、Redis 和代理。停止唯一旧写入进程，例如 `docker compose stop -t 45 app`。
   确认正常退出、最终保存成功、源数据可读且没有其他写入者，禁止旧容器自动重启。
3. 将验证过的 v2 镜像配置为 Compose 的 `app` 镜像。在维护状态执行下列命令。
   `--writers-stopped` 表示操作者已经核实停写。仓库的 Redis 7.4 配置支持
   [本机 AOF 落盘确认](https://redis.io/docs/latest/commands/waitaof/)。

```bash
docker compose run --rm --no-deps -T app python -m backend.app.room_migration migrate \
  --writers-stopped --wait-aof --source-revision "$SOURCE_REVISION" --plugin-revision "$PLUGIN_REVISION"
docker compose run --rm --no-deps -T app python -m backend.app.room_migration verify
```

4. 核对 `total` 等于 `migrated` 加上 `expired` 各原因的合计。核对完整内容、席位、
   私密房和截止时间。断线倒计时继续，`expiredSince` 单独统计读取时已经到期、尚未清扫的房间。
   保持维护并执行 `docker compose up -d --no-deps --no-build --force-recreate app`。
   核实内部健康和 `docker compose exec -T app python -m backend.app.room_migration verify`，
   再重启一次应用并重复核对。确认有效席位、到期回收和数据库状态，最后移除维护标记并验证公网访问。

转换中断后保持维护。先用 `verify` 判断是否已经切换。未切换时，仅可对相同源内容和相同提交
重试转换。若已切换，命令只报告 `already_active`。状态不明、缺少切换记录、来源改变或有任何
未解释差异时，禁止清空、覆盖、回退旧镜像或重新启用 v1。核实活动批次后用兼容版本修复。

## 低内存生产部署

物理内存不足 2 GiB、只负责运行服务的生产服务器，使用专用入口发布新代码：

```bash
python3 scripts/deploy_low_memory.py
```

该入口与 `restart.py` 共享同一套源码更新、部署锁、Docker 构建、社区插件发布校验、数据库迁移、容器切换和健康检查逻辑，不维护第二份部署流程。区别只在前端镜像阶段：它生成相同的 Vite 生产资源，但不在低内存服务器上重复执行 `vue-tsc`、游戏图标检查和主题检查，并将 Node.js 堆上限从完整构建的 768 MiB 降至 256 MiB。社区插件边界检查和部署后的后端插件加载校验仍会执行。

为避免正在运行的 MySQL、Redis 和应用容器与 Docker 构建争抢内存，专用入口会先停止这三个容器，因此部署期间会有一个短暂维护窗口。镜像构建、插件校验或容器切换失败时（包括用户按下 `Ctrl+C`），脚本会重新启动原有容器；新镜像成功启动后则按正常流程等待健康检查。进程被操作系统强制终止或服务器断电时无法执行自动恢复，此时可使用 `python3 scripts/restart.py --restart-only` 启动原有容器。

低内存入口同样支持常用参数：

```bash
python3 scripts/deploy_low_memory.py --no-pull
python3 scripts/deploy_low_memory.py --build-timeout 3600
```

它仍要求至少 1 GiB 可用 Swap。发布前应在开发机或 CI 运行完整测试和 `npm --prefix frontend run build`；`restart.py` 的标准完整构建行为保持不变。

三套模型 AI 使用一致的构建开关：`ENABLE_PIKAFISH_AI`、`ENABLE_KATAGO_AI` 和
`ENABLE_DOUZERO_AI`，取值只能是 `0` 或 `1`，默认全部启用。关闭一项会跳过对应
下载、编译或运行依赖，并从最终应用镜像中省略该引擎和模型。

仓库已固定保存一套完整的 DouZero WP 三角色模型。启用 DouZero 时，构建会校验并
把模型放入应用镜像；新部署不需要手工准备权重，运行容器也不需要额外挂载权重目录。

每次运行都会先以 `--ff-only` 更新主仓库的 `main` 分支，再把所有 Git
Submodule 更新到各自配置的远端分支（`game-hall-community-games` 为 `origin/main`）。
主仓库记录的子模块提交是开发、CI、复现和回滚使用的已验证基线，不限制服务器获取社区仓库的最新正式代码。
如果主仓库版本发生变化，当前进程不会继续使用已经载入内存的旧部署逻辑，而是以
`--no-pull` 重新执行同一个入口文件；低内存入口也会保持低内存构建配置。

Submodule 对主项目本身是可选依赖：普通克隆未初始化它时，主项目会以零社区插件运行。生产环境执行正常更新流程时，脚本仍会初始化并更新社区仓库；拉取、构建或插件校验失败都会终止部署。使用 `--no-pull` 时则按当前检出状态构建，因此未初始化 Submodule 会得到仅含官方游戏的镜像。

源码更新后，部署分成三个阶段：

1. 构建新的应用镜像，前端插件会在这个阶段完成清单同步、类型检查和生产构建。
2. 使用新镜像读取社区发布注册表并严格加载全部已发布插件，检查清单、必需文件、Python 入口和引擎契约。
3. 只有前两步成功才替换当前应用容器，并等待健康检查。

Docker 镜像将 Python 与 AI 重依赖安装在只受 `backend/pyproject.toml`、模型文件和 AI 构建开关影响的稳定层中，业务代码和前端产物位于后续轻量层。普通代码更新不会重新安装或重新生成完整的 PyTorch 依赖层。部署输出使用纯文本 BuildKit 进度，构建期间每 30 秒报告一次仍在运行，并记录主要阶段耗时，便于区分依赖构建、镜像导出、插件校验和健康检查。脚本还使用进程锁拒绝同一仓库的并发部署或重启。

在 Linux 主机上，脚本会读取 `/proc/meminfo`。物理内存不足 2 GiB 时会自动启用低内存构建：先完成 Python 依赖层，再执行前端依赖安装、完整类型检查和生产构建，同时把 Node.js 堆限制在已经过完整构建验证的 768 MiB。部署阶段、校验内容和最终镜像均不改变。低内存主机必须至少有 1 GiB 可用 Swap；不足时脚本会在 Docker 构建前明确退出，避免像无 Swap 主机那样拖死 SSH、网站和容器健康检查。`--restart-only` 不执行构建，因此不受此限制。

构建或插件校验失败时，当前正在运行的应用容器不会被替换。正常更新并重启：

```bash
python3 scripts/restart.py
```

镜像构建默认最多等待 30 分钟；超过后脚本会停止本次部署，且不会用未完成的镜像替换当前应用。首次启用全部 AI、网络较慢或机器性能较低时，可以显式延长：

```bash
python3 scripts/restart.py --build-timeout 3600
```

如果只想用当前已经检出的代码重建，不更新主仓库和社区仓库，仍然会执行相同的构建和插件校验：

```bash
python3 scripts/restart.py --no-pull
```

从另一台电脑远程更新服务器：

```bash
ssh root@SERVER_IP 'cd /opt/game-hall && python3 scripts/restart.py'
```

完整部署模式必须在主仓库的 `main` 分支运行；当主仓库存在未提交的受跟踪文件，或子模块存在会被检出覆盖的本地修改时会拒绝更新。`--restart-only` 不读取或修改 Git 状态。脚本会检查 Docker、`.env` 和入口配置；完整部署会执行 Compose 数据库迁移依赖并重新构建应用镜像，两种模式都会等待应用容器健康，HTTPS 模式还会验证本机 `443` 上的受信任证书和代理响应。它不会执行 `docker compose down -v`，也不会删除 MySQL、Redis 或 Caddy 数据卷。

主仓库应定期把已经在生产验证过的 `game-hall-community-games` 提交更新为新的子模块基线，但社区插件发布不需要等待主仓库同步指针。需要回滚时，先检出目标主仓库与子模块提交，再使用 `--no-pull` 重建。
