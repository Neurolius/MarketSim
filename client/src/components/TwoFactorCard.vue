<script setup>
import { computed, onBeforeMount, ref } from "vue";
import axios from "axios";
import QrcodeVue from "qrcode.vue";
import AppIcon from "@/components/AppIcon.vue";
import { errorText } from "@/utils/apiHelper";

const secret = ref("");
const otpUrl = ref("");
const code = ref("");
const isConfirmed = ref(false);
const activeUntil = ref("");
const error = ref("");

const activeUntilText = computed(() =>
  activeUntil.value
    ? new Date(activeUntil.value).toLocaleTimeString("ru-RU")
    : "",
);

async function loadStatus() {
  const { data } = await axios.get("/api/profile/otp-status/");
  isConfirmed.value = data.confirmed;
  activeUntil.value = data.active_until ?? "";
}

async function refreshKey() {
  error.value = "";
  const { data } = await axios.post("/api/profile/refresh-totp/");
  secret.value = data.secret;
  otpUrl.value = data.url;
  isConfirmed.value = false;
  activeUntil.value = "";
  code.value = "";
}

async function verifyCode() {
  error.value = "";
  try {
    const { data } = await axios.post("/api/profile/otp-login/", {
      key: code.value,
    });
    isConfirmed.value = data.success;
    activeUntil.value = data.active_until;
    secret.value = "";
    otpUrl.value = "";
    code.value = "";
  } catch (requestError) {
    error.value = errorText(requestError);
  }
}

onBeforeMount(loadStatus);
</script>

<template>
  <section class="card">
    <div class="card-header">
      <h2 class="card-title">Двухфакторная аутентификация</h2>
    </div>
    <div class="card-body form">
      <div class="twofa-status">
        <span
          class="twofa-status-icon"
          :class="isConfirmed ? 'is-on' : 'is-off'"
        >
          <AppIcon
            :name="isConfirmed ? 'shield-check' : 'shield-alert'"
            large
          />
        </span>
        <div>
          <div class="text-strong">
            {{ isConfirmed ? "Код подтверждён" : "Код не подтверждён" }}
          </div>
          <div class="text-muted text-sm">
            {{
              isConfirmed
                ? `Изменение данных разрешено до ${activeUntilText}`
                : "Подтвердите код, чтобы изменять данные"
            }}
          </div>
        </div>
      </div>

      <div v-if="otpUrl" class="form-field">
        <span class="form-label">QR-код для приложения-аутентификатора</span>
        <QrcodeVue
          :value="otpUrl"
          :size="200"
          :margin="4"
          role="img"
          aria-label="QR-код настройки двухфакторной аутентификации"
        />
        <span class="form-hint">
          Отсканируйте QR-код или введите ключ вручную, затем подтвердите
          шестизначный код из приложения.
        </span>
        <code class="twofa-secret">{{ secret }}</code>
      </div>
      <p v-else class="form-hint">
        Введите код из приложения. Для первой настройки сгенерируйте ключ.
      </p>

      <form class="form" @submit.prevent="verifyCode">
        <div class="form-field">
          <label class="form-label" for="twofa-code">Код из приложения</label>
          <input
            id="twofa-code"
            v-model="code"
            class="form-input code-input"
            :class="{ 'is-invalid': error }"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
          />
          <span v-if="error" class="form-error-text">
            {{ error }}
          </span>
        </div>
        <div class="inline-row">
          <button
            class="btn btn-primary"
            type="submit"
            :disabled="code.length !== 6"
          >
            Подтвердить код
          </button>
          <button
            class="btn btn-secondary"
            type="button"
            @click="refreshKey"
          >
            Сгенерировать новый ключ
          </button>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.code-input {
  max-width: 240px;
  font-variant-numeric: tabular-nums;
}

.code-input.is-invalid {
  border-color: var(--color-down);
}

.twofa-secret {
  padding: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-alt);
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}
</style>
