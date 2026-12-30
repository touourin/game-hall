<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, MoonStar, KeyRound, LogIn, Mail, UserPlus, UserRound } from '@lucide/vue'
import { currentScheme } from '../theme'
import { ACCOUNT_USERNAME_PATTERN, isValidAccountUsername } from '../account'
import ThemeSwitch from '../components/ThemeSwitch.vue'
import UiButton from '../components/ui/UiButton.vue'

const props = defineProps<{
  busy: boolean
  error: string | null
  emailAvailable?: boolean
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
const showUsernameError = computed(() => (
  mode.value === 'register'
  && normalizedUsername.value !== ''
  && !ACCOUNT_USERNAME_PATTERN.test(normalizedUsername.value)
))
const normalizedRegistrationEmail = computed(() => props.emailAvailable ? registrationEmail.value.trim() : '')
watch(() => props.emailAvailable, (enabled) => {
  if (!enabled && mode.value === 'reset') switchMode('login')
})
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
        <div class="account-brand">
          <template v-if="currentScheme === 'light'"><i aria-hidden="true" />PLAYROOM</template>
          <template v-else><MoonStar :size="30" />竞技大厅</template>
        </div>
        <ThemeSwitch compact />
        <div class="account-intro-copy">
          <h2>好友到齐，<br />开局见分晓。</h2>
          <p>邀朋友推理、对弈、打牌，或独自挑战个人纪录。</p>
        </div>
      </aside>

      <section class="account-card">
      <h1>{{ mode === 'login' ? '玩家登录' : mode === 'register' ? '建立玩家档案' : mode === 'guest' ? '游客入席' : '找回账号密码' }}</h1>
      <p v-if="mode === 'login'" class="account-copy">登录后可继续对局、查看战绩。</p>
      <p v-else-if="mode === 'guest'" class="account-copy">有游客参与的对局不会计入任何玩家战绩。</p>
      <p v-else-if="mode === 'reset'" class="account-copy">验证码会发送到账号已经绑定的邮箱。</p>
      <p v-else id="registration-hint" class="account-copy" aria-live="polite">
        <span v-if="showUsernameError" class="field-hint">账号名不支持中文，仅限英文、数字和 . _ @ + -</span>
        <span v-else-if="registrationEmailError && normalizedRegistrationEmail" class="field-hint" role="alert">{{ registrationEmailError }}</span>
        <span v-else-if="registrationEmailMessage && registrationEmailVerifiedForInput" role="status">{{ registrationEmailMessage }}</span>
        <span v-else-if="normalizedRegistrationEmail">如需绑定邮箱，请先在这里完成验证。</span>
        <span v-else>账号名用英文或数字，昵称可用中文。</span>
      </p>

      <div v-if="mode !== 'reset'" class="segmented-control account-mode" aria-label="登录、注册或游客入席">
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'login' }"
          :aria-pressed="mode === 'login'"
          @click="switchMode('login')"
        >
          登录
        </button>
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'register' }"
          :aria-pressed="mode === 'register'"
          @click="switchMode('register')"
        >
          注册
        </button>
        <button
          type="button"
          data-ui-interaction="choice"
          :class="{ active: mode === 'guest' }"
          :aria-pressed="mode === 'guest'"
          @click="switchMode('guest')"
        >
          游客
        </button>
      </div>

      <button v-else type="button" class="account-back-button" data-ui-interaction="choice" @click="returnToLogin">
        <ArrowLeft :size="15" />返回登录
      </button>

      <form class="account-form" @submit.prevent="submit">
        <div class="account-identity-fields">
          <label v-if="mode !== 'guest'" class="field">
            <span>{{ mode === 'reset' ? '账号名或已绑定邮箱' : '账号名' }}</span>
            <input
              v-model="username"
              minlength="2"
              :maxlength="mode === 'reset' ? 254 : 50"
              autocomplete="username"
              :pattern="mode === 'register' ? '[A-Za-z0-9._@+\\-]+' : undefined"
              :aria-invalid="showUsernameError"
              :aria-describedby="showUsernameError ? 'registration-hint' : undefined"
              :placeholder="mode === 'reset' ? '输入账号名或绑定邮箱' : mode === 'register' ? '2–50 位' : '2–50 个字符，仅用于登录'"
              :disabled="mode === 'reset' && resetState !== 'idle'"
            />
          </label>

          <label v-if="mode === 'register' || mode === 'guest'" class="field">
            <span>游戏昵称</span>
            <input
              v-model="playerName"
              minlength="1"
              maxlength="12"
              autocomplete="nickname"
              placeholder="1–12 个字符"
            />
          </label>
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
              placeholder="至少 6 位"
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
              placeholder="再次输入"
            />
          </label>
        </div>

        <div
          v-if="mode === 'register' && emailAvailable"
          class="registration-email-row"
          :class="{ 'with-code': registrationEmailVerifiedForInput }"
        >
          <label class="field">
            <span>{{ registrationEmailVerifiedForInput ? '邮箱' : '邮箱（选填）' }}</span>
            <input
              v-model="registrationEmail"
              type="email"
              maxlength="254"
              autocomplete="email"
              placeholder="用于找回密码"
              :disabled="registrationEmailBusy"
            />
          </label>
          <label v-if="registrationEmailVerifiedForInput" class="field">
            <span>邮箱验证码</span>
            <input
              v-model="registrationEmailCode"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
              placeholder="6 位数字"
              :disabled="registrationEmailBusy"
            />
          </label>
          <UiButton
            variant="secondary"
            type="button"
            :aria-label="registrationEmailVerifiedForInput ? '重新发送验证码' : undefined"
            :disabled="!canRequestRegistrationEmailCode"
            @click="requestRegistrationCode"
          >
            {{ registrationEmailBusy ? '发送中' : registrationEmailVerifiedForInput ? '重发' : '发送验证码' }}
          </UiButton>
        </div>

        <button
          v-if="mode === 'login' && emailAvailable"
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

        <small v-if="mode === 'guest'" class="guest-account-note">
          游客身份保留 7 天，期间可以断线重连。
        </small>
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
  grid-template-columns: minmax(0, 1.13fr) minmax(0, 1fr);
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
  grid-template-columns: minmax(0, 1fr);
  align-content: center;
  padding: 36px clamp(36px, 4.8vw, 60px);
}
.account-card h1 { margin: 0; line-height: 1.25; }
.account-form {
  --input-height: 48px;
  --row-gap: 12px;
  --field-gap: 6px;
  --submit-height: 50px;
  display: flex;
  flex-direction: column;
  gap: var(--row-gap);
  /* Reserve the three registration rows so the banner and tabs stay in place. */
  min-height: calc(3 * (20px + var(--field-gap) + var(--input-height) + var(--row-gap)) + var(--submit-height));
}
.account-form .field {
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--field-gap);
  margin: 0;
}
.account-form .field > span { font-weight: 500; font-size: 14px; line-height: 20px; }
.account-form .field input {
  min-width: 0;
  min-height: var(--input-height);
  padding-inline: 12px;
  background: var(--surface-strong);
  box-shadow: none;
  border-radius: 13px;
}
.account-form > .ui-button { margin-top: auto; min-height: var(--submit-height); }
.account-form :deep(.ui-button) { font-weight: 600; border-radius: 14px; box-shadow: none; }
.account-mode { margin-inline: 0; background: var(--surface-strong); border: none; padding: 3px; }
.account-mode button { border-radius: 8px; font-weight: 500; }
.account-mode button.active { background: var(--selected-control); }
.account-back-button,.forgot-password-button,.reset-resend-button { border: 0; padding: 0; color: var(--accent); background: transparent; font: inherit; font-size: 14px; font-weight: 500; min-height: 40px; cursor: pointer; }
.account-back-button { width: fit-content; display: inline-flex; align-items: center; gap: 5px; margin: 4px 0 16px; }
.forgot-password-button { align-self: end; margin-top: -4px; }
.reset-resend-button { align-self: center; }
.reset-resend-button:disabled { cursor: not-allowed; opacity: .55; }
.account-reset-message { margin: 0; border: 1px solid color-mix(in srgb, var(--green) 36%, var(--line)); border-radius: var(--radius-control); padding: 10px 12px; color: var(--green); background: color-mix(in srgb, var(--green) 7%, var(--surface-inset)); font-size: 11px; font-weight: 700; line-height: 1.6; }
.account-page--register .account-identity-fields,
.registration-password-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.registration-email-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 10px;
}
.registration-email-row :deep(.ui-button) { min-height: var(--input-height); padding-inline: 14px; }
.registration-email-row.with-code {
  grid-template-columns: minmax(0, 1fr) clamp(100px, 30%, 120px) auto;
  gap: 8px;
}
.registration-email-row.with-code input { padding-inline: 8px; }
.registration-email-row.with-code :deep(.ui-button) { padding-inline: 10px; }
.field-hint { color: var(--negative-ink, var(--red)); }
.account-copy, .account-error, .account-reset-message { overflow-wrap: anywhere; }
.daylight .account-intro {
  background:
    linear-gradient(0deg, #08090bf2, #090b10a3 29%, transparent 60%),
    linear-gradient(140deg, #ffffffb8, transparent 40%),
    var(--hero-image) 74% 50% / cover no-repeat;
}
@container account-gate (max-width: 60rem) {
  .account-stage {
    width: min(100%, 32rem);
    grid-template-columns: minmax(0, 1fr);
    border-radius: 24px;
  }
  .account-intro {
    min-height: clamp(130px, 42cqi, 180px);
    justify-content: center;
    padding: 24px;
    background:
      linear-gradient(90deg, #050a10a3, transparent 68%),
      var(--hero-image) 74% 32% / cover no-repeat;
  }
  .account-intro .theme-toggle { top: 10px; right: 10px; }
  .daylight .account-intro {
    background:
      linear-gradient(90deg, #ffffff99, transparent 65%),
      var(--hero-image) 74% 32% / cover no-repeat;
  }
  .account-intro-copy { display: none; }
  .account-card { padding: 24px clamp(16px, 5.5cqi, 36px) 28px; }
  .account-copy { margin-block: 6px 18px; font-size: 13px; }
}
@container account-gate (max-width: 22rem) {
  .account-form .field input { padding-inline: 9px; }
  .registration-email-row :deep(.ui-button) { padding-inline: 10px; font-size: 13px; }
  .account-copy { font-size: 12px; }
}
@media (max-width: 540px) {
  .account-page { padding-inline: calc(13px + env(safe-area-inset-left)) calc(13px + env(safe-area-inset-right)); }
}
@media (max-height: 720px) {
  .account-page { padding-block: calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-bottom)); }
  @container account-gate (max-width: 60rem) {
    .account-intro { min-height: clamp(72px, 100svh - 500px, 136px); }
    .account-card { padding-block: 18px 22px; }
    .account-form { --input-height: 44px; --row-gap: 8px; }
    .account-copy { margin-block: 4px 12px; }
    .account-card .account-mode { margin-bottom: 12px; }
  }
}
@media (min-width: 620px) and (max-height: 540px) {
  .account-page { padding-block: calc(4px + env(safe-area-inset-top)) calc(4px + env(safe-area-inset-bottom)); }
  .account-stage { width: min(100%, 54rem); grid-template-columns: 2fr 3fr; }
  .account-stage .account-intro { min-height: 0; justify-content: start; padding: 18px; background-position: center, 74% center; }
  .account-intro-copy { display: none; }
  .account-intro .theme-toggle { top: 10px; right: 10px; }
  .account-card { padding: 10px clamp(16px, 3vw, 28px); }
  .account-card h1 { font-size: 22px; }
  .account-copy { margin-block: 0 6px; font-size: 13px; }
  .account-card .account-mode { margin-bottom: 8px; }
  .account-mode button { min-height: 38px; }
  .account-form { --input-height: 44px; --submit-height: 44px; --field-gap: 4px; --row-gap: 6px; }
}
@media (min-width: 620px) and (max-height: 420px) {
  .account-card h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}

.account-brand, .account-intro-copy h2, .account-card h1 {
  font-family: var(--display-font);
  letter-spacing: var(--title-spacing);
  font-weight: 800;
}
.account-brand { color: var(--accent); }
.daylight .account-brand { font: 900 23px Impact, "Arial Black", sans-serif; }
.daylight .account-brand i {
  width: 7px;
  height: 20px;
  margin-right: 20px;
  transform: skewX(-16deg);
  background: #fb5336;
  box-shadow: 9px 0 #ffb232, 18px 0 #3a40bd;
}
.daylight .account-intro-copy h2 { text-shadow: 3px 3px #252149; }

</style>
