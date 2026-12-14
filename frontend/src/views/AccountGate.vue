<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, Gamepad2, KeyRound, LogIn, Mail, UserPlus, UserRound } from '@lucide/vue'
import { currentScheme } from '../theme'
import { isValidAccountUsername } from '../account'
import ThemeSwitch from '../components/ThemeSwitch.vue'
import UiButton from '../components/ui/UiButton.vue'

const props = defineProps<{
  busy: boolean
  error: string | null
  registrationEmailBusy?: boolean
  registrationEmailError?: string | null
  registrationEmailMessage?: string | null
  registrationEmailRequestedFor?: string
  passwordResetState?: 'idle' | 'code-sent' | 'complete'
  passwordResetError?: string | null
  passwordResetMessage?: string | null
}>()

const emit = defineEmits<{
  login: [payload: { username: string; password: string }]
  register: [payload: {
    username: string
    playerName: string
    password: string
    email?: string
    emailCode?: string
  }]
  registrationEmailCode: [email: string]
  guest: [payload: { playerName: string }]
  passwordResetStart: []
  passwordResetCode: [identifier: string]
  passwordResetConfirm: [payload: { identifier: string; code: string; password: string }]
}>()

const mode = ref<'login' | 'register' | 'guest' | 'reset'>('login')
const username = ref('')
const playerName = ref('')
const registrationEmail = ref('')
const registrationEmailCode = ref('')
const password = ref('')
const confirmPassword = ref('')
const resetCode = ref('')
const localError = ref<string | null>(null)
const resetState = computed(() => props.passwordResetState ?? 'idle')
const normalizedUsername = computed(() => username.value.trim())
const registrationUsernameValid = computed(() => (
  isValidAccountUsername(normalizedUsername.value)
))
const normalizedRegistrationEmail = computed(() => registrationEmail.value.trim())
const registrationEmailValid = computed(() => (
  normalizedRegistrationEmail.value === ''
  || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedRegistrationEmail.value)
))
const registrationEmailVerifiedForInput = computed(() => (
  normalizedRegistrationEmail.value !== ''
  && normalizedRegistrationEmail.value === props.registrationEmailRequestedFor
))
const canRequestRegistrationEmailCode = computed(() => (
  normalizedRegistrationEmail.value !== ''
  && registrationEmailValid.value
  && !props.registrationEmailBusy
  && !props.busy
))

const canSubmit = computed(() => {
  if (mode.value === 'guest') {
    return playerName.value.trim().length >= 1
      && playerName.value.trim().length <= 12
  }
  if (mode.value === 'reset') {
    if (resetState.value === 'complete') return false
    if (username.value.trim().length < 2) return false
    if (resetState.value === 'idle') return true
    return /^\d{6}$/.test(resetCode.value)
      && password.value.length >= 6
      && password.value === confirmPassword.value
  }
  if (
    username.value.trim().length < 2
    || username.value.trim().length > 50
    || password.value.length < 6
  ) {
    return false
  }
  if (mode.value === 'register') {
    return (
      registrationUsernameValid.value
      && playerName.value.trim().length >= 1
      && password.value === confirmPassword.value
      && registrationEmailValid.value
      && (
        normalizedRegistrationEmail.value === ''
        || (
          registrationEmailVerifiedForInput.value
          && /^\d{6}$/.test(registrationEmailCode.value)
        )
      )
    )
  }
  return true
})

function switchMode(nextMode: 'login' | 'register' | 'guest') {
  mode.value = nextMode
  localError.value = null
  password.value = ''
  confirmPassword.value = ''
  resetCode.value = ''
  emit('passwordResetStart')
}

function openPasswordReset() {
  mode.value = 'reset'
  localError.value = null
  password.value = ''
  confirmPassword.value = ''
  resetCode.value = ''
  emit('passwordResetStart')
}

function returnToLogin() {
  switchMode('login')
}

function requestRegistrationCode() {
  localError.value = null
  if (!canRequestRegistrationEmailCode.value) return
  registrationEmailCode.value = ''
  emit('registrationEmailCode', normalizedRegistrationEmail.value)
}

function submit() {
  localError.value = null
  if (mode.value === 'guest') {
    emit('guest', { playerName: playerName.value.trim() })
    return
  }
  if (mode.value === 'reset') {
    if (resetState.value === 'complete') return
    const identifier = username.value.trim()
    if (resetState.value === 'idle') {
      emit('passwordResetCode', identifier)
      return
    }
    if (password.value !== confirmPassword.value) {
      localError.value = '两次输入的新密码不一致'
      return
    }
    emit('passwordResetConfirm', {
      identifier,
      code: resetCode.value,
      password: password.value,
    })
    return
  }
  if (mode.value === 'register') {
    if (!registrationUsernameValid.value) {
      localError.value = '账号名只能使用英文字母、数字及 . _ @ + -'
      return
    }
    if (password.value !== confirmPassword.value) {
      localError.value = '两次输入的密码不一致'
      return
    }
    if (
      normalizedRegistrationEmail.value
      && (
        !registrationEmailVerifiedForInput.value
        || !/^\d{6}$/.test(registrationEmailCode.value)
      )
    ) {
      localError.value = '请先发送并输入当前邮箱的 6 位验证码'
      return
    }
    emit('register', {
      username: username.value.trim(),
      playerName: playerName.value.trim(),
      password: password.value,
      ...(normalizedRegistrationEmail.value
        ? {
            email: normalizedRegistrationEmail.value,
            emailCode: registrationEmailCode.value,
          }
        : {}),
    })
    return
  }
  emit('login', {
    username: username.value.trim(),
    password: password.value,
  })
}
</script>

<template>
  <main
    class="account-page page-container"
    :class="{ 'account-page--register': mode === 'register', daylight: currentScheme === 'light' }"
  >
    <section class="account-stage">
      <aside class="account-intro" aria-label="游戏大厅介绍">
        <div class="account-brand"><Gamepad2 :size="30" :stroke-width="2.2" />竞技大厅</div>
        <ThemeSwitch compact />
        <div class="account-intro-copy">
          <h2>好友到齐，<br />开局见分晓。</h2>
          <p>邀朋友推理、对弈、打牌，或独自挑战个人纪录。</p>
        </div>
      </aside>

      <section class="account-card">
      <h1>{{ mode === 'login' ? '玩家登录' : mode === 'register' ? '建立玩家档案' : mode === 'guest' ? '游客入席' : '找回账号密码' }}</h1>
      <p class="account-copy">
        {{
          mode === 'login'
            ? '登录后可继续对局、查看战绩。'
            : mode === 'register'
              ? '使用账号名登录，游戏中显示昵称。'
              : mode === 'guest'
                ? '有游客参与的对局不会计入任何玩家战绩。'
                : '验证码会发送到账号已经绑定的邮箱。'
        }}
      </p>

      <div v-if="mode !== 'reset'" class="segmented-control account-mode" aria-label="登录、注册或游客入席">
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'login' }"
          @click="switchMode('login')"
        >
          登录
        </button>
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'register' }"
          @click="switchMode('register')"
        >
          注册
        </button>
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'guest' }"
          @click="switchMode('guest')"
        >
          游客
        </button>
      </div>

      <button v-else type="button" class="account-back-button" data-ui-interaction="choice" @click="returnToLogin">
        <ArrowLeft :size="15" />返回登录
      </button>

      <form class="account-form" @submit.prevent="submit">
        <label v-if="mode !== 'guest'" class="field">
          <span>{{ mode === 'reset' ? '账号名或已绑定邮箱' : '账号名' }}</span>
          <input
            v-model="username"
            minlength="2"
            :maxlength="mode === 'reset' ? 254 : 50"
            autocomplete="username"
            :pattern="mode === 'register' ? '[A-Za-z0-9._@+\\-]+' : undefined"
            :aria-invalid="mode === 'register' && normalizedUsername !== '' && !registrationUsernameValid"
            :placeholder="mode === 'reset' ? '输入账号名或绑定邮箱' : mode === 'register' ? '2–50 位英文、数字或 . _ @ + -' : '2–50 个字符，仅用于登录'"
            :disabled="mode === 'reset' && resetState !== 'idle'"
          />
          <small
            v-if="mode === 'register'"
            class="field-hint"
            :class="{ invalid: normalizedUsername !== '' && !registrationUsernameValid }"
          >仅支持英文字母、数字和 . _ @ + -，不支持中文</small>
        </label>

        <label v-if="mode === 'register' || mode === 'guest'" class="field">
          <span>游戏昵称</span>
          <input
            v-model="playerName"
            minlength="1"
            maxlength="12"
            autocomplete="nickname"
            :placeholder="mode === 'guest' ? '1–12 个字符，本次游客身份使用' : '1–12 个字符，对局中显示'"
          />
        </label>

        <div v-if="mode === 'register'" class="registration-email-fields">
          <div class="registration-email-row">
            <label class="field">
              <span>邮箱（选填）</span>
              <input
                v-model="registrationEmail"
                type="email"
                maxlength="254"
                autocomplete="email"
                placeholder="用于找回密码"
                :disabled="registrationEmailBusy"
              />
            </label>
            <UiButton
              variant="secondary"
              block
              type="button"
              :disabled="!canRequestRegistrationEmailCode"
              @click="requestRegistrationCode"
            >
              <Mail :size="17" />
              {{ registrationEmailBusy ? '正在发送…' : registrationEmailVerifiedForInput ? '重新发送验证码' : '发送验证码' }}
            </UiButton>
          </div>
          <small class="registration-email-hint">如需绑定邮箱，请先在这里完成验证。留空可直接注册。</small>
          <label v-if="registrationEmailVerifiedForInput" class="field">
            <span>6 位邮箱验证码</span>
            <input
              v-model="registrationEmailCode"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
              placeholder="输入邮件中的 6 位验证码"
              :disabled="registrationEmailBusy"
            />
          </label>
          <p
            v-if="registrationEmailError"
            class="account-error"
            role="alert"
          >
            {{ registrationEmailError }}
          </p>
          <p
            v-if="registrationEmailMessage && registrationEmailVerifiedForInput"
            class="account-reset-message"
            role="status"
          >
            {{ registrationEmailMessage }}
          </p>
        </div>

        <label v-if="mode === 'login'" class="field">
          <span>密码</span>
          <input
            v-model="password"
            type="password"
            minlength="6"
            maxlength="128"
            autocomplete="current-password"
            placeholder="至少 6 个字符"
          />
        </label>

        <div v-else-if="mode === 'register'" class="registration-password-fields">
          <label class="field">
            <span>密码</span>
            <input
              v-model="password"
              type="password"
              minlength="6"
              maxlength="128"
              autocomplete="new-password"
              placeholder="至少 6 个字符"
            />
          </label>
          <label class="field">
            <span>确认密码</span>
            <input
              v-model="confirmPassword"
              type="password"
              minlength="6"
              maxlength="128"
              autocomplete="new-password"
              placeholder="再次输入密码"
            />
          </label>
        </div>

        <button
          v-if="mode === 'login'"
          type="button"
          class="forgot-password-button"
          data-ui-interaction="choice"
          @click="openPasswordReset"
        >
          忘记密码？
        </button>

        <label v-if="mode === 'reset' && resetState === 'code-sent'" class="field">
          <span>6 位邮箱验证码</span>
          <input
            v-model="resetCode"
            inputmode="numeric"
            maxlength="6"
            autocomplete="one-time-code"
            placeholder="输入邮件中的 6 位验证码"
          />
        </label>

        <label v-if="mode === 'reset' && resetState === 'code-sent'" class="field">
          <span>新密码</span>
          <input
            v-model="password"
            type="password"
            minlength="6"
            maxlength="128"
            autocomplete="new-password"
            placeholder="至少 6 个字符"
          />
        </label>

        <label v-if="mode === 'reset' && resetState === 'code-sent'" class="field">
          <span>确认新密码</span>
          <input
            v-model="confirmPassword"
            type="password"
            minlength="6"
            maxlength="128"
            autocomplete="new-password"
            placeholder="再次输入新密码"
          />
        </label>

        <p v-if="localError || (mode === 'reset' ? passwordResetError : error)" class="account-error" role="alert">
          {{ localError || (mode === 'reset' ? passwordResetError : error) }}
        </p>

        <p v-if="mode === 'reset' && passwordResetMessage" class="account-reset-message" role="status">
          {{ passwordResetMessage }}
        </p>

        <UiButton
          v-if="!(mode === 'reset' && resetState === 'complete')"
          variant="primary"
          block
          type="submit"
          :disabled="busy || !canSubmit"
        >
          <UserPlus v-if="mode === 'register'" :size="18" />
          <UserRound v-else-if="mode === 'guest'" :size="18" />
          <Mail v-else-if="mode === 'reset' && resetState === 'idle'" :size="18" />
          <KeyRound v-else-if="mode === 'reset'" :size="18" />
          <LogIn v-else :size="18" />
          {{ busy ? '请稍候…' : mode === 'login' ? '登录' : mode === 'register' ? '注册并进入' : mode === 'guest' ? '以游客身份进入' : resetState === 'idle' ? '发送邮箱验证码' : '确认重置密码' }}
        </UiButton>
        <UiButton
          v-else
          variant="primary"
          block
          type="button"
          @click="returnToLogin"
        >
          <LogIn :size="18" />返回登录
        </UiButton>
        <button
          v-if="mode === 'reset' && resetState === 'code-sent'"
          type="button"
          class="reset-resend-button"
          data-ui-interaction="choice"
          :disabled="busy"
          @click="$emit('passwordResetCode', username.trim())"
        >
          没收到？重新发送验证码
        </button>
        <small v-if="mode === 'guest'" class="guest-account-note">
          游客身份保留 7 天，期间可以断线重连。
        </small>
      </form>
      </section>
    </section>
  </main>
</template>

<style scoped>
.account-page {
  width: min(100%, 70rem);
  container: account-gate / inline-size;
}
.account-stage {
  width: 100%;
  display: grid;
  grid-template-columns: 1.13fr 1fr;
  align-items: stretch;
  overflow: hidden;
  border-radius: 30px;
  background: var(--account-surface);
  box-shadow: var(--hall-card-shadow);
}
.account-intro {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 610px;
  padding: 42px;
  background:
    linear-gradient(0deg, #08090bf7 1%, #090b10b3 32%, transparent 62%),
    linear-gradient(140deg, #02050895, transparent 46%),
    var(--hero-image) 74% 50% / cover no-repeat;
}
.account-intro .theme-toggle {
  position: absolute;
  top: 30px;
  right: 30px;
  background: var(--surface-glass);
  backdrop-filter: blur(12px);
}
.account-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 22px;
  letter-spacing: -.02em;
  font-weight: 650;
}
.account-intro-copy { margin-top: auto; color: #f5f5f7; }
.account-intro-copy h2 {
  font-size: clamp(36px, 4.3vw, 48px);
  font-weight: 670;
  letter-spacing: -.035em;
  line-height: 1.21;
  margin: 0 0 15px;
}
.account-intro-copy p { margin: 0; color: #dbdbdf; font-size: 15px; line-height: 1.7; }
.account-card {
  width: 100%;
  min-width: 0;
  display: grid;
  align-content: center;
  padding: clamp(32px, 5vw, 60px);
}
.account-page--register .account-card { padding: 32px 38px; }
.account-page--register .account-stage { grid-template-columns: 1fr 1.12fr; }
.account-form .field { margin-bottom: 4px; }
.account-form .field > span { font-weight: 500; font-size: 14px; }
.account-form .field input { min-width: 0; background: var(--surface-strong); box-shadow: none; border-radius: 13px; }
.account-form :deep(.ui-button) { font-weight: 600; border-radius: 14px; box-shadow: none; }
.account-mode { margin-inline: 0; background: var(--surface-strong); border: none; padding: 3px; }
.account-mode button { border-radius: 8px; font-weight: 500; }
.account-mode button.active { background: var(--selected-control); }
.account-back-button,.forgot-password-button,.reset-resend-button { border: 0; padding: 0; color: var(--accent); background: transparent; font: inherit; font-size: 14px; font-weight: 500; min-height: 40px; cursor: pointer; }
.account-back-button { width: fit-content; display: inline-flex; align-items: center; gap: 5px; margin: 4px 0 16px; }
.forgot-password-button { justify-self: end; margin-top: -4px; }
.reset-resend-button { justify-self: center; }
.reset-resend-button:disabled { cursor: not-allowed; opacity: .55; }
.account-reset-message { margin: 0; border: 1px solid color-mix(in srgb, var(--green) 36%, var(--line)); border-radius: var(--radius-control); padding: 10px 12px; color: var(--green); background: color-mix(in srgb, var(--green) 7%, var(--surface-inset)); font-size: 11px; font-weight: 700; line-height: 1.6; }
.account-page--register .account-form > .field,.registration-email-fields .field { margin-bottom: 0; }
.registration-email-fields { display: grid; gap: 8px; }
.registration-email-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(150px, auto); align-items: end; gap: 10px; }
.registration-email-row :deep(.ui-button) { min-height: 52px; }
.registration-email-hint { color: var(--text-soft); font-size: 12px; font-weight: 400; line-height: 1.5; }
.registration-password-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.registration-password-fields .field { margin-bottom: 0; }
.field-hint { margin-top: -2px; color: var(--muted); font-size: 12px; line-height: 1.5; }
.field-hint.invalid { color: var(--danger); }
.daylight .account-intro {
  background:
    linear-gradient(0deg, #08090bf2, #090b10a3 29%, transparent 60%),
    linear-gradient(140deg, #ffffffb8, transparent 40%),
    var(--hero-image) 74% 50% / cover no-repeat;
}
@container account-gate (max-width: 60rem) {
  .account-stage, .account-page--register .account-stage {
    width: min(100%, 32rem);
    grid-template-columns: 1fr;
    border-radius: 24px;
  }
  .account-intro {
    min-height: clamp(130px, 42cqi, 180px);
    justify-content: center;
    padding: 24px;
    background:
      linear-gradient(90deg, #050a10a3, transparent 68%),
      var(--hero-image) 62% 28% / cover no-repeat;
  }
  .account-intro .theme-toggle { top: 10px; right: 10px; }
  .daylight .account-intro {
    background:
      linear-gradient(90deg, #ffffff99, transparent 65%),
      var(--hero-image) 62% 28% / cover no-repeat;
  }
  .account-intro-copy { display: none; }
  .account-card, .account-page--register .account-card { padding: 24px clamp(18px, 5.5cqi, 36px) 32px; }
  .account-card h1 { margin-top: 0; }
  .account-copy { margin-block: 6px 18px; font-size: 13px; }
}
@container account-gate (max-width: 28rem) {
  .registration-email-row,.registration-password-fields { grid-template-columns: 1fr; }
}
@media (max-width: 540px) {
  .account-page { align-content: start; padding-inline: calc(13px + env(safe-area-inset-left)) calc(13px + env(safe-area-inset-right)); }
}
</style>
