import classicPreview from '../../assets/avalon/role-skins/classic-tabletop/preview.webp'
import darkPreview from '../../assets/avalon/role-skins/dark-chronicle/preview.webp'
import academyPreview from '../../assets/avalon/role-skins/star-academy/preview.webp'
import grailPreview from '../../assets/avalon/role-skins/grail-myth/preview.webp'

// These identifiers are persisted in per-account selections and per-room locks.
export type RoleSkinId =
  | 'classic-tabletop'
  | 'dark-chronicle'
  | 'star-academy'
  | 'grail-myth'

export type RoleSkinTier = '初级' | '中级' | '终极'

export type AvalonRoleCode =
  | 'merlin'
  | 'percival'
  | 'loyal_servant'
  | 'dissenting_courtier'
  | 'shadow_merlin'
  | 'assassin'
  | 'morgana'
  | 'mordred'
  | 'oberon'
  | 'minion'

export type RoleSkinRoleCode = AvalonRoleCode

export type AvalonRoleAlignment = 'good' | 'evil'

export interface RoleSkinRoleDefinition {
  code: RoleSkinRoleCode
  name: string
  alignment: AvalonRoleAlignment
}

export type RoleSkinLoadout = Record<RoleSkinRoleCode, RoleSkinId>

export interface RoleArtworkFraming {
  scale: number
  originXPercent: number
  originYPercent: number
}

export const ROLE_SKIN_STORAGE_KEY = 'avalon:role-skin'
const ROLE_SKIN_LOCK_STORAGE_PREFIX = 'avalon:role-skin-lock:'
const ROLE_SKIN_LOADOUT_STORAGE_PREFIX = 'avalon:role-skin-loadout:'
const ROLE_SKIN_LOADOUT_LOCK_STORAGE_PREFIX = 'avalon:role-skin-loadout-lock:'

export const ROLE_SKINS: Array<{
  id: RoleSkinId
  name: string
  description: string
  tier: RoleSkinTier
  preview: string
}> = [
  {
    id: 'classic-tabletop',
    name: '像素星旅',
    description: '像素星空与湖畔灯火',
    tier: '初级',
    preview: classicPreview,
  },
  {
    id: 'dark-chronicle',
    name: '墨染风华',
    description: '山水墨色与一抹朱红',
    tier: '中级',
    preview: darkPreview,
  },
  {
    id: 'star-academy',
    name: '星轨学园',
    description: '晴空下的魔法学园',
    tier: '中级',
    preview: academyPreview,
  },
  {
    id: 'grail-myth',
    name: '白昼花冠',
    description: '水晶花境与流光花瓣',
    tier: '终极',
    preview: grailPreview,
  },
]

const DEFAULT_ROLE_ARTWORK_FRAMING: RoleArtworkFraming = {
  scale: 1,
  originXPercent: 50,
  originYPercent: 50,
}

const ROLE_ARTWORK_FRAMING: Partial<
  Record<RoleSkinId, Partial<Record<AvalonRoleCode, RoleArtworkFraming>>>
> = {}

export const ROLE_SKIN_ROLES: RoleSkinRoleDefinition[] = [
  { code: 'merlin', name: '梅林', alignment: 'good' },
  { code: 'shadow_merlin', name: '暗影梅林', alignment: 'good' },
  { code: 'percival', name: '派西维尔', alignment: 'good' },
  { code: 'loyal_servant', name: '亚瑟的忠臣', alignment: 'good' },
  { code: 'dissenting_courtier', name: '心怀异念之臣', alignment: 'good' },
  { code: 'assassin', name: '刺客', alignment: 'evil' },
  { code: 'morgana', name: '莫甘娜', alignment: 'evil' },
  { code: 'mordred', name: '莫德雷德', alignment: 'evil' },
  { code: 'oberon', name: '奥伯伦', alignment: 'evil' },
  { code: 'minion', name: '莫德雷德的爪牙', alignment: 'evil' },
]

export function isRoleSkinId(
  value: string | null | undefined,
): value is RoleSkinId {
  return ROLE_SKINS.some((skin) => skin.id === value)
}

function roleSkinLockKey(roomCode: string): string {
  return `${ROLE_SKIN_LOCK_STORAGE_PREFIX}${roomCode.trim().toUpperCase()}`
}

function roleSkinLoadoutKey(accountId: string): string {
  return `${ROLE_SKIN_LOADOUT_STORAGE_PREFIX}${accountId.trim() || 'guest'}`
}

function roleSkinLoadoutLockKey(roomCode: string): string {
  return `${ROLE_SKIN_LOADOUT_LOCK_STORAGE_PREFIX}${roomCode.trim().toUpperCase()}`
}

function parsedRoleSkinLoadout(value: string | null): RoleSkinLoadout | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as Partial<Record<RoleSkinRoleCode, string>>
    if (!parsed || typeof parsed !== 'object') return null
    const loadout = {} as RoleSkinLoadout
    for (const role of ROLE_SKIN_ROLES) {
      const skin = role.code === 'shadow_merlin'
        ? parsed.shadow_merlin ?? parsed.merlin
        : role.code === 'dissenting_courtier'
          ? parsed.dissenting_courtier ?? parsed.loyal_servant
        : parsed[role.code]
      loadout[role.code] = isRoleSkinId(skin) ? skin : 'classic-tabletop'
    }
    return loadout
  } catch {
    return null
  }
}

export function defaultRoleSkinLoadout(
  skin: RoleSkinId = 'classic-tabletop',
): RoleSkinLoadout {
  return Object.fromEntries(
    ROLE_SKIN_ROLES.map((role) => [role.code, skin]),
  ) as RoleSkinLoadout
}

export function roleSkinRoleCode(roleCode: string): RoleSkinRoleCode | null {
  return ROLE_SKIN_ROLES.some((role) => role.code === roleCode)
    ? roleCode as RoleSkinRoleCode
    : null
}

export function storedRoleSkinLoadout(accountId: string): RoleSkinLoadout {
  const key = roleSkinLoadoutKey(accountId)
  const saved = parsedRoleSkinLoadout(localStorage.getItem(key))
  if (saved) {
    localStorage.setItem(key, JSON.stringify(saved))
    return saved
  }
  const migrated = defaultRoleSkinLoadout(storedRoleSkin())
  localStorage.setItem(key, JSON.stringify(migrated))
  return migrated
}

export function rememberRoleSkinLoadout(
  accountId: string,
  loadout: RoleSkinLoadout,
): void {
  localStorage.setItem(roleSkinLoadoutKey(accountId), JSON.stringify(loadout))
}

export function storedRoleSkinLoadoutLock(
  roomCode: string,
): RoleSkinLoadout | null {
  const key = roleSkinLoadoutLockKey(roomCode)
  const saved = parsedRoleSkinLoadout(localStorage.getItem(key))
  if (saved) {
    localStorage.setItem(key, JSON.stringify(saved))
    return saved
  }
  const legacySkin = storedRoleSkinLock(roomCode)
  if (!legacySkin) return null
  const migrated = defaultRoleSkinLoadout(legacySkin)
  localStorage.setItem(key, JSON.stringify(migrated))
  return migrated
}

export function lockRoleSkinLoadout(
  roomCode: string,
  loadout: RoleSkinLoadout,
): RoleSkinLoadout {
  localStorage.setItem(roleSkinLoadoutLockKey(roomCode), JSON.stringify(loadout))
  return loadout
}

export function clearRoleSkinLoadoutLock(roomCode: string): void {
  localStorage.removeItem(roleSkinLoadoutLockKey(roomCode))
  clearRoleSkinLock(roomCode)
}

export function storedRoleSkin(): RoleSkinId {
  const saved = localStorage.getItem(ROLE_SKIN_STORAGE_KEY)
  if (isRoleSkinId(saved)) return saved
  if (saved !== null) {
    localStorage.setItem(ROLE_SKIN_STORAGE_KEY, 'classic-tabletop')
  }
  return 'classic-tabletop'
}

export function storedRoleSkinLock(roomCode: string): RoleSkinId | null {
  const key = roleSkinLockKey(roomCode)
  const saved = localStorage.getItem(key)
  if (isRoleSkinId(saved)) return saved
  if (saved !== null) localStorage.removeItem(key)
  return null
}

export function clearRoleSkinLock(roomCode: string): void {
  localStorage.removeItem(roleSkinLockKey(roomCode))
}

export function roleSkinName(skin: RoleSkinId): string {
  return ROLE_SKINS.find((choice) => choice.id === skin)?.name ?? '身份卡'
}

export function roleArtworkFraming(
  roleCode: string,
  skin: RoleSkinId,
): RoleArtworkFraming {
  const role = roleSkinRoleCode(roleCode)
  return (role && ROLE_ARTWORK_FRAMING[skin]?.[role]) ?? DEFAULT_ROLE_ARTWORK_FRAMING
}

export function isRoleSkinAvailable(
  roleCode: string,
  skin: RoleSkinId,
): boolean {
  return roleArtwork(roleCode, skin) !== null
}

// Use small renditions for the ten lobby tiles and the individual style picker.
// Full-resolution portraits are reserved for private reveals and gallery details.
const artwork = import.meta.glob<string>(
  '../../assets/avalon/role-skins/*/{roles,thumbnails}/*.webp',
  { eager: true, import: 'default' },
)

function portraitUrl(skin: RoleSkinId, folder: 'roles' | 'thumbnails', role: AvalonRoleCode) {
  const filename = role.replaceAll('_', '-')
  return artwork[`../../assets/avalon/role-skins/${skin}/${folder}/${filename}.webp`] ?? null
}

export function roleThumbnail(role: AvalonRoleCode, skin: RoleSkinId): string | null {
  return portraitUrl(skin, 'thumbnails', role) ?? roleArtwork(role, skin)
}

export function roleArtwork(
  roleCode: string,
  skin: RoleSkinId,
): string | null {
  const role = roleSkinRoleCode(roleCode)
  return role ? portraitUrl(skin, 'roles', role) : null
}
