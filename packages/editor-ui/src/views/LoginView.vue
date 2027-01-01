<script setup lang="ts">
/**
 * Sign in.
 *
 * There is no form. Mica does not hold passwords, so there is nothing for an
 * editor to type here — the button hands the browser to the identity provider,
 * which does the actual authenticating and sends it back.
 *
 * The error banner exists because the round trip can fail after the provider
 * is satisfied: someone can authenticate perfectly well and still not be
 * admitted to this site, and that has to read as "ask for access", not as
 * "your password was wrong".
 *
 * In local mode this screen is not reached at all: there is no provider, no
 * account and nobody to be, and the session starts as the page is served. The
 * redirect below is the fallback for the one way in that skips that — a
 * browser still holding `/admin/login` from an earlier session.
 */

import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useSession } from "@/stores/session";
import Wordmark from "@/components/Wordmark.vue";
import Words from "@/components/Words.vue";
import { t, type Text } from "@/lib/language";

const session = useSession();
const route = useRoute();
const router = useRouter();

const busy = ref(false);

/** Set by the callback when it bounces the browser back here with a reason. */
const error = ref<string | null>(null);

const provider = computed(() => session.config.value?.provider);
/** Local mode: no provider to send anybody to, so there is nothing to show. */
const authDisabled = computed(() => session.config.value?.authRequired === false);

/** Where to land afterwards. Always a path on this server. */
const returnTo = computed(() => {
  const redirect = route.query["redirect"];
  return typeof redirect === "string" && redirect.startsWith("/admin")
    ? redirect
    : "/admin/";
});

/** The callback sends a code, never a sentence, so the URL carries no address (#150). */
const REFUSALS: Record<string, Text> = {
  rate_limited: "Too many sign-in attempts. Wait a few minutes, then sign in again.",
  expired: "That sign-in attempt expired or was not started here. Please try again.",
  failed: "Sign-in could not be completed. Please try again.",
  not_admitted: "You are signed in at your provider, but that account has no access to this site. Ask whoever runs it to add you.",
  too_large: "Sign-in could not be completed: your account details are too large.",
};

onMounted(() => {
  const reason = route.query["error"];
  if (typeof reason === "string") error.value = t(REFUSALS[reason] ?? "Sign-in could not be completed.");

  // No provider, no question to ask. Straight to the editor.
  if (authDisabled.value && !error.value) signIn();
});

/** After a start that failed: the same page again, when Mica answers. */
async function tryAgain(): Promise<void> {
  busy.value = true;
  await session.restore();
  busy.value = false;
  const redirect = route.query["redirect"];
  if (session.isActive.value) await router.replace(typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/");
}

function signIn(): void {
  busy.value = true;
  session.signIn(returnTo.value);
}
</script>

<template>
  <!-- Local mode: a held breath, not a screen. -->
  <div v-if="authDisabled && !error" class="grid min-h-full place-items-center p-6">
    <p class="text-sm text-muted">{{ t("Opening the editor…") }}</p>
  </div>

  <div v-else-if="session.startProblem.value" class="grid min-h-full place-items-center p-6">
    <div class="w-full max-w-sm space-y-4 text-center">
      <h1 class="text-lg font-semibold tracking-tight">{{ t("The editor could not open") }}</h1>
      <p role="alert" class="text-sm text-muted">{{ session.startProblem.value }}</p>
      <button type="button" class="btn-primary" :disabled="busy" @click="tryAgain">{{ t("Try again") }}</button>
    </div>
  </div>

  <div v-else class="grid min-h-full place-items-center p-6">
    <div class="w-full max-w-sm">
      <div class="mb-7 flex flex-col items-center gap-4 text-center">
        <Wordmark class="h-8" />
        <div>
          <h1 class="text-lg font-semibold tracking-tight">{{ t("Sign in to Mica") }}</h1>
          <p class="mt-0.5 text-sm text-muted">{{ t("Manage your website content.") }}</p>
        </div>
      </div>

      <div class="card space-y-4 p-5">
        <p v-if="error" role="alert" class="rounded-md border border-danger/15 bg-danger-soft px-4 py-3 text-sm text-danger">
          {{ error }}
        </p>

        <button type="button" class="btn-primary w-full" :disabled="busy" @click="signIn">
          {{ busy ? t("Redirecting…") : authDisabled ? t("Continue") : t("Sign in") }}
        </button>

        <p v-if="provider && !authDisabled" class="text-center text-xs text-muted">
          <Words text="You will be taken to {provider} to sign in."><template #provider><span class="font-medium">{{ provider }}</span></template></Words>
        </p>
      </div>

      <p v-if="!authDisabled" class="mt-4 text-center text-xs text-muted">
        {{ t("Mica does not hold your password. Trouble signing in is a question for whoever runs your identity provider; no access once you are in is a question for a site administrator.") }}
      </p>
    </div>
  </div>
</template>
