<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowLeft, ChevronLeft, ChevronRight, LockKeyhole, Sparkles, X } from '@lucide/vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import AvalonCrystalBloom from './AvalonCrystalBloom.vue'
import { ROLE_SKIN_ROLES, ROLE_SKINS, roleArtwork, type RoleSkinId, type RoleSkinLoadout } from './roleSkins'
import { isRoleSkinUnlocked, type AvalonRoleSkinProgress } from './roleSkinProgress'

const props = defineProps<{
  progress: AvalonRoleSkinProgress
  loadout: RoleSkinLoadout
  busy: boolean
}>()
const emit = defineEmits<{ equip: [skin: RoleSkinId] }>()

const gallery = ref<HTMLDialogElement>()
const open = ref(false)
const collection = ref(ROLE_SKINS.find(skin => skin.tier === '终极')!)
const focusIndex = ref<number | null>(null)
const cards = computed(() => ROLE_SKIN_ROLES.map((role, index) => ({
  ...role,
  artwork: roleArtwork(role.code, collection.value.id)!,
  unlocked: isRoleSkinUnlocked(props.progress, role.code, collection.value.id),
  // The preview sheet has five columns and a row per faction.
  position: `${(index % 5) * 25}% ${Math.floor(index / 5) * 100}%`,
})))
const active = computed(() => focusIndex.value === null ? null : cards.value[focusIndex.value])
const unlocked = computed(() => cards.value.filter(role => role.unlocked).length)
const equipped = computed(() => cards.value.every(role => props.loadout[role.code] === collection.value.id))
const canEquip = computed(() => !props.busy && !equipped.value && unlocked.value === cards.value.length)

async function show() {
  focusIndex.value = null
  open.value = true
  await nextTick()
  gallery.value?.showModal()
}

async function inspect(index: number | null) {
  const previous = focusIndex.value
  focusIndex.value = index
  await nextTick()
  if (index === null && previous !== null) {
    gallery.value?.querySelectorAll<HTMLButtonElement>('.portrait')[previous]?.focus()
  } else if (previous === null) gallery.value?.querySelector<HTMLButtonElement>('.back')?.focus()
}

function step(delta: number) {
  if (focusIndex.value === null) return
  const count = cards.value.length
  focusIndex.value = (focusIndex.value + delta + count) % count
}

function equip() {
  if (!canEquip.value) return
  emit('equip', collection.value.id)
  gallery.value?.close()
}
</script>

<template>
  <button type="button" class="open-gallery" aria-haspopup="dialog" @click="show">整套预览</button>
  <dialog
    ref="gallery"
    class="portrait-gallery"
    aria-label="阿瓦隆身份画册"
    @close="open = false"
    @click.self="gallery?.close()"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <section v-if="open" class="gallery-body">
      <header>
        <UiIconButton v-if="active" class="back" aria-label="返回整套预览" @click="inspect(null)">
          <ArrowLeft :size="18" />
        </UiIconButton>
        <h2 aria-live="polite">{{ active?.name ?? '身份画册' }}</h2>
        <UiIconButton aria-label="关闭画册" @click="gallery?.close()"><X :size="19" /></UiIconButton>
      </header>
      <div class="collections" role="group" aria-label="画风">
        <button
          v-for="skin in ROLE_SKINS" :key="skin.id" type="button"
          :aria-pressed="collection.id === skin.id" @click="collection = skin"
        >
          <span><Sparkles v-if="skin.tier === '终极'" :size="12" aria-hidden="true" />{{ skin.tier }}</span>{{ skin.name }}
        </button>
      </div>
      <div v-show="!active" class="portraits">
        <button
          v-for="(role, index) in cards" :key="role.code" type="button"
          class="portrait" :aria-label="`放大查看${role.name}`" @click="inspect(index)"
        >
          <span class="art" :style="{ backgroundImage: `url(${collection.preview})`, backgroundPosition: role.position }" />
          <span class="caption">{{ role.name }}<LockKeyhole v-if="!role.unlocked" :size="12" aria-label="未解锁" /></span>
        </button>
      </div>
      <div v-if="active" class="detail">
        <div class="artwork">
          <img :key="active.artwork" :src="active.artwork" :alt="`${collection.name} · ${active.name}`" />
          <AvalonCrystalBloom :skin="collection.id" />
        </div>
        <UiIconButton aria-label="上一张" @click="step(-1)"><ChevronLeft :size="22" /></UiIconButton>
        <UiIconButton aria-label="下一张" @click="step(1)"><ChevronRight :size="22" /></UiIconButton>
      </div>
      <footer>
        <span>{{ active?.alignment === 'good' ? '亚瑟阵营' : active ? '莫德雷德阵营' : collection.description }}</span>
        <button type="button" class="equip" :disabled="!canEquip" @click="equip">
          {{ busy ? '等待解锁信息' : equipped ? '已使用整套' : canEquip ? '使用整套' : `已解锁 ${unlocked} / ${cards.length}` }}
        </button>
      </footer>
    </section>
  </dialog>
</template>

<style scoped>
.open-gallery, .equip {
  min-height: 44px;
  padding: 0 15px;
  border: 0;
  border-radius: 14px;
  background: var(--surface-strong);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.portrait-gallery {
  width: min(100% - 24px, 950px);
  max-width: none;
  max-height: none;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 26px;
  color: var(--text);
  background: var(--modal-surface);
  box-shadow: var(--shadow);
}
.portrait-gallery::backdrop { background: #06070c99; backdrop-filter: blur(14px); }
.gallery-body {
  --inset: clamp(12px, 2vw, 24px);
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  height: min(92dvh, 820px);
  padding-inline: var(--inset);
}
header, footer, .caption { display: flex; align-items: center; gap: 10px; }
header { padding-block: 14px; }
h2 { margin: 0 auto 0 0; font-size: 22px; font-weight: 650; }
.collections {
  display: flex;
  padding: 3px;
  background: var(--surface-strong);
  border-radius: 14px;
}
.collections button {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  padding-inline: 1px;
  min-height: 44px;
  border: 0;
  border-radius: 11px;
  background: none;
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}
.collections span { margin-right: 8px; font-size: 11px; font-weight: 500; }
.collections span svg { vertical-align: -2px; margin-right: 3px; }
.collections [aria-pressed="true"] { background: var(--selected-control); color: var(--text); box-shadow: var(--shadow-contact); }
.portraits {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-content: start;
  gap: 14px;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 16px 2px;
}
.portrait { min-width: 0; border: 0; padding: 0; background: none; cursor: zoom-in; }
.art {
  display: block;
  aspect-ratio: 2 / 3;
  border-radius: 12px;
  background-size: 500% 200%;
  background-repeat: no-repeat;
  background-color: var(--surface-strong);
}
.caption { justify-content: center; gap: 4px; padding-top: 7px; font-size: 13px; font-weight: 550; }
.caption svg { color: var(--muted); }
.detail { position: relative; min-height: 0; padding-block: 14px; container-type: size; display: grid; place-items: center; grid-template-columns: 100%; }
.artwork { position: relative; width: min(100%, 66.66666cqh); aspect-ratio: 2 / 3; }
.detail img { display: block; width: 100%; height: 100%; object-fit: contain; }
.detail button {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  color: white;
  background: #121318a6;
  backdrop-filter: blur(10px);
}
.detail button:first-of-type { left: 6px; }
.detail button:last-of-type { right: 6px; }
footer { justify-content: space-between; border-top: 1px solid var(--line); padding-block: 12px; color: var(--muted); font-size: 13px; }
.equip:enabled { background: var(--primary-start); color: var(--primary-text); }
.equip:disabled { opacity: 1; color: var(--muted); cursor: default; }
@media (min-width: 721px) and (min-height: 541px) {
  .portrait-gallery { width: min(100% - 24px, clamp(630px, 153dvh - 390px, 950px)); }
}
@media (max-width: 720px) {
  .portraits { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 8px; }
  .collections span { display: block; margin: 0 0 1px; }
  .collections button, .caption, footer { font-size: 12px; }
  .caption { flex-wrap: wrap; }
  .portrait-gallery { border-radius: 20px; }
  header { padding-block: 10px; }
}
@media (max-width: 400px) {
  .portraits { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-height: 540px) and (min-width: 560px) {
  .gallery-body { grid-template-columns: 180px minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 0 14px; }
  .portraits, .detail { grid-area: 1 / 2 / 4 / 3; }
  .portraits { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  header { padding-block: 6px; }
  h2 { font-size: 15px; }
  .collections { flex-direction: column; overflow: auto; }
  .collections span { display: inline; margin-right: 5px; }
  footer { display: grid; padding-block: 6px; text-align: center; }
  footer span { display: none; }
}
</style>
