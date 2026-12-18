"""Room entry rules shared by the lobby, realtime commands and friend invitations."""

from .models import ArcadePlayer, ArcadeRoom


def join_restriction(room: ArcadeRoom, max_players: int, *, is_guest: bool) -> str | None:
    if room.phase != "lobby":
        return "游戏已经开始，不能加入新玩家"
    if is_guest and not room.options.get("allowGuests", True):
        return "这个房间仅允许登录玩家加入"
    if not room.has_online_humans:
        return "房间成员暂时都不在线，请等待原成员恢复房间"
    if len(room.players) >= max_players:
        return "房间已经满员"
    return None


def can_invite_friends(room: ArcadeRoom, player: ArcadePlayer, max_players: int) -> bool:
    return (
        player.is_seated_human
        and player.connected
        and not player.is_guest
        and join_restriction(room, max_players, is_guest=False) is None
    )


def watch_restriction(room: ArcadeRoom, *, is_guest: bool = False) -> str | None:
    if not room.has_online_humans:
        return "房间成员暂时都不在线，无法观战"
    if room.phase == "lobby":
        return "游戏尚未开始，请直接加入房间"
    if room.phase == "finished":
        return "本局已经结束，暂时不能加入观战"
    if not room.options.get("allowSpectators", True):
        return "房主没有开启观战"
    if is_guest and not room.options.get("allowGuests", True):
        return "这个房间不允许游客观战"
    return None


def visible_in_lobby(room: ArcadeRoom) -> bool:
    if not room.listed:
        return False
    # A full waiting room still needs to be visible to returning members.
    if room.phase == "lobby":
        return room.has_online_humans
    return watch_restriction(room) is None
