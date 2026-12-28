<script setup lang="ts">
/**
 * Navigation frame.
 *
 * The sidebar is generated from the content model: collections first, then
 * media, then singletons, then the system page. Nothing here is hard-coded per
 * customer.
 *
 * The identity block at the foot is the one part that is not the editor. It
 * appears only where a provider said who somebody is, which means it is absent
 * on a developer's own machine — no name, no avatar, no sign-out, and no empty
 * space reserved for them. It belongs to the self-hosted shell rather than to
 * the editor, and moves there when the packages split.
 */

import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  CircleHelp,
  Files,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Send,
  Settings,
  SlidersHorizontal,
  Sun,
} from "@lucide/vue";

import { announcement } from "@/lib/announce";
import { useSchema } from "@/stores/schema";
import { useSession } from "@/stores/session";
import { useStaging } from "@/stores/staging";
import DocumentOverlay from "./DocumentOverlay.vue";
import PreviewPane from "./PreviewPane.vue";
import SidebarChoice from "./SidebarChoice.vue";
import SiteHeader from "./SiteHeader.vue";
import { useColorScheme, type ColorScheme } from "@/composables/useColorScheme";
import { usePreviewPane } from "@/composables/usePreviewPane";
import { drawingOf } from "@/lib/icons";
import { chooseLanguage, languageChoice, LANGUAGES, plural, t, type LanguageChoice } from "@/lib/language";

const route = useRoute();

/* Appearance: the system's light or dark mode, or a choice that this browser keeps. */
const { scheme, choose } = useColorScheme();
const appearances = computed<Array<{ value: ColorScheme; label: string; icon: Component }>>(() => [
  { value: "system", label: t("System"), icon: Monitor },
  { value: "light", label: t("Light"), icon: Sun },
  { value: "dark", label: t("Dark"), icon: Moon },
]);

/* The language: the browser's, or a choice that this browser keeps. Each language has its own name, in each language. */
const languages = computed<Array<{ value: LanguageChoice; label: string; lang?: string; icon?: Component; short?: string }>>(() => [
  { value: "system", label: t("As in the browser"), icon: Languages },
  ...LANGUAGES.map(({ value, name }) => ({ value, label: name, lang: value, short: value.toUpperCase() })),
]);
const router = useRouter();
const session = useSession();
const pane = usePreviewPane();
const staging = useStaging();
const { collections, singletons, schema, siteName } = useSchema();

function reloadPage(): void {
  // The unsaved-changes guard asks first when a form has edits.
  window.location.reload();
}

/** The server uses a newer content model than this page shows. */
const modelChanged = computed(() => {
  const serving = staging.status.value?.model;
  return serving !== undefined && schema.value !== null && serving.revision !== schema.value.revision;
});

/**
 * Minutes until the session ends, when that is soon. Each response names the
 * end, so the check asks nobody: asking would extend an idle session, and the
 * idle limit must still end a session in an unattended tab.
 */
const endsInMinutes = ref<number | null>(null);
const WARN_MS = 5 * 60_000;

function checkExpiry(): void {
  const at = session.expiresAt.value;
  const left = at && !session.ended.value ? Date.parse(at) - Date.now() : null;
  endsInMinutes.value = left !== null && left > 0 && left < WARN_MS ? Math.max(1, Math.round(left / 60_000)) : null;
}

const expiryTimer = window.setInterval(checkExpiry, 30_000);
onUnmounted(() => window.clearInterval(expiryTimer));

async function stayIn(): Promise<void> {
  await session.extend();
  checkExpiry();
}

function signInAgain(): void {
  session.signIn(`/admin${route.fullPath}`);
}

const menuOpen = ref(false);
const drawer = ref<HTMLElement | null>(null);
const menuButton = ref<HTMLButtonElement | null>(null);

// Below this width the sidebar is a drawer; closed, it must leave the tab order.
const wide = window.matchMedia("(min-width: 1024px)");
const isWide = ref(wide.matches);
const onWidth = (event: MediaQueryListEvent) => (isWide.value = event.matches);
wide.addEventListener("change", onWidth);
onUnmounted(() => wide.removeEventListener("change", onWidth));

const drawerHidden = computed(() => !isWide.value && !menuOpen.value);

watch(menuOpen, async (open) => {
  if (isWide.value) return;
  await nextTick();
  if (open) drawer.value?.querySelector<HTMLElement>("a, button")?.focus();
  else if (drawer.value?.contains(document.activeElement)) menuButton.value?.focus();
});

function skipToContent(): void {
  document.getElementById("main")?.focus();
}

function onDrawerKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && menuOpen.value) {
    menuOpen.value = false;
    menuButton.value?.focus();
  }
}

// On a phone the sidebar is an overlay; navigating must dismiss it.
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);

// The badge refreshes when a view saves, discards or publishes, and when the editor
// comes back to the window, where a colleague's work may have changed it (#76).
const refreshOnFocus = () => void staging.refresh();
onMounted(() => {
  void staging.refresh();
  window.addEventListener("focus", refreshOnFocus);
});
onUnmounted(() => window.removeEventListener("focus", refreshOnFocus));

const initials = computed(() => {
  const source = session.identity.value?.name || session.identity.value?.email || "";
  return (
    source
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
});

async function signOut(): Promise<void> {
  await session.signOut();
  await router.push({ name: "login" });
}
</script>

<template>
  <!-- Moves the focus in code: a "#main" in the address would load the page again. -->
  <a href="#main" class="skip-link" @click.prevent="skipToContent">{{ t("Skip to the content") }}</a>
  <p class="sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</p>

  <div class="flex min-h-full">
    <!-- Backdrop for the mobile overlay -->
    <div
      v-if="menuOpen"
      class="fixed inset-0 z-20 bg-scrim lg:hidden"
      aria-hidden="true"
      @click="menuOpen = false"
    />

    <!-- On a wide screen it stays in place, with the window's height: only its list of content scrolls. -->
    <aside
      id="main-navigation"
      ref="drawer"
      :inert="drawerHidden"
      :class="[
        'fixed inset-y-0 left-0 z-30 flex w-[220px] shrink-0 flex-col border-r border-line bg-sidebar text-ink-soft transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
        menuOpen ? 'translate-x-0' : '-translate-x-full',
      ]"
      @keydown="onDrawerKeydown"
    >
      <SiteHeader />

      <nav class="flex-1 space-y-5 overflow-y-auto px-2 py-3" :aria-label="t('Main')">
        <div>
          <RouterLink :to="{ name: 'dashboard' }" class="nav-link">
            <LayoutDashboard :size="14" aria-hidden="true" />
            {{ t("Overview") }}
          </RouterLink>
          <RouterLink :to="{ name: 'changes' }" class="nav-link">
            <Send :size="14" aria-hidden="true" />
            <span class="flex-1">{{ t("Publish") }}</span>
            <span
              v-if="staging.editCount.value > 0"
              class="rounded-full bg-glint px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-on-glint"
              :aria-label="plural(staging.editCount.value, '{count} pending edit', '{count} pending edits')"
            >
              {{ staging.editCount.value }}
            </span>
          </RouterLink>
        </div>

        <div v-if="collections.length">
          <p class="nav-heading">{{ t("Content") }}</p>
          <RouterLink
            v-for="collection in collections"
            :key="collection.name"
            :to="{ name: 'collection', params: { collection: collection.name } }"
            class="nav-link"
          >
            <component :is="drawingOf(collection.icon, Files)" :size="14" aria-hidden="true" />
            {{ collection.label }}
          </RouterLink>
          <RouterLink :to="{ name: 'media' }" class="nav-link">
            <ImageIcon :size="14" aria-hidden="true" />
            {{ t("Media") }}
          </RouterLink>
        </div>

        <div v-if="singletons.length">
          <p class="nav-heading">{{ t("Settings") }}</p>
          <RouterLink
            v-for="singleton in singletons"
            :key="singleton.name"
            :to="{ name: 'singleton', params: { name: singleton.name } }"
            class="nav-link"
          >
            <component :is="drawingOf(singleton.icon, SlidersHorizontal)" :size="14" aria-hidden="true" />
            {{ singleton.label }}
          </RouterLink>
        </div>

        <div>
          <p class="nav-heading">{{ t("Deployment") }}</p>
          <RouterLink :to="{ name: 'system' }" class="nav-link">
            <Settings :size="14" aria-hidden="true" />
            {{ t("System") }}
          </RouterLink>
          <a href="https://mica.build/docs/editing/" target="_blank" rel="noopener noreferrer" class="nav-link">
            <CircleHelp :size="14" aria-hidden="true" />
            {{ t("Help for editors") }}
            <span class="sr-only">{{ t("(opens in a new tab)") }}</span>
          </a>
        </div>
      </nav>

      <div class="space-y-2.5 border-t border-line px-3 py-2.5">
        <SidebarChoice :model-value="scheme" :legend="t('Appearance')" name="appearance" :options="appearances" @update:model-value="choose" />
        <SidebarChoice :model-value="languageChoice" :legend="t('Language')" name="language" :options="languages" @update:model-value="chooseLanguage" />
      </div>

      <!-- Absent entirely where there is no provider: see the note above. -->
      <div v-if="session.showsIdentity.value" class="border-t border-line p-2">
        <div class="flex items-center gap-2.5 rounded-md px-2 py-2">
          <span
            class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-on-primary"
            aria-hidden="true"
          >
            {{ initials }}
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs font-medium text-ink-soft">
              {{ session.identity.value?.name || session.identity.value?.email }}
            </span>
          </span>
        </div>

        <button type="button" class="sidebar-signout mt-1 w-full" @click="signOut">
          <LogOut :size="14" aria-hidden="true" />
          {{ t("Sign out") }}
        </button>
      </div>
    </aside>

    <div class="relative flex min-w-0 flex-1 flex-col">
      <header
        class="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden"
      >
        <button
          ref="menuButton"
          type="button"
          class="btn-ghost -ml-1 px-2"
          :aria-expanded="menuOpen"
          aria-controls="main-navigation"
          @click="menuOpen = !menuOpen"
        >
          <Menu :size="20" aria-hidden="true" />
          <span class="sr-only">{{ t("Toggle navigation") }}</span>
        </button>
        <span class="min-w-0 truncate text-sm font-semibold">{{ siteName }}</span>
      </header>

      <!-- Below the overlay form, the main form keeps its state, and takes no input. -->
      <main id="main" tabindex="-1" data-document-form :inert="!!pane.overlay.value" class="min-w-0 flex-1 bg-ground focus:outline-none">
        <div v-if="session.ended.value" role="alert" class="flex flex-wrap items-center gap-3 border-b border-line bg-danger-soft px-4 py-2.5 text-sm sm:px-6">
          <span class="min-w-0 flex-1">
            {{ t("Your session ended, so Mica cannot save. Your changes stay in this tab: sign in again, and you can restore them.") }}
          </span>
          <button type="button" class="btn-primary" @click="signInAgain">{{ t("Sign in again") }}</button>
        </div>
        <div v-else-if="endsInMinutes !== null" role="status" class="flex flex-wrap items-center gap-3 border-b border-line bg-warning-soft px-4 py-2.5 text-sm sm:px-6">
          <span class="min-w-0 flex-1">
            {{ plural(endsInMinutes, "Your session ends in {count} minute. Save your work.", "Your session ends in {count} minutes. Save your work.") }}
          </span>
          <button type="button" class="btn-secondary" @click="stayIn">{{ t("Stay signed in") }}</button>
        </div>
        <div v-if="modelChanged" role="status" class="flex flex-wrap items-center gap-3 border-b border-line bg-warning-soft px-4 py-2.5 text-sm sm:px-6">
          <span class="min-w-0 flex-1">{{ t("The content model changed: there are new or changed fields. Save your work, then load the page again.") }}</span>
          <button type="button" class="btn-secondary" @click="reloadPage">{{ t("Load again") }}</button>
        </div>
        <slot />
      </main>

      <DocumentOverlay />
    </div>

    <PreviewPane />
  </div>
</template>

<style scoped>
@reference "../style.css";

.skip-link {
  @apply sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md
    focus:bg-raised focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-lg;
}

.nav-heading {
  @apply px-3 pb-1.5 text-xs font-semibold text-muted;
}

.nav-link {
  @apply flex h-9 items-center gap-2.5 rounded-full px-3 text-sm text-ink-soft
    transition hover:bg-surface hover:text-ink;
  transition-duration: var(--mica-duration-fast);
  transition-timing-function: var(--mica-ease-standard);
}

.nav-link.router-link-active {
  @apply bg-primary font-semibold text-on-primary;
}

.sidebar-signout {
  @apply flex items-center justify-start gap-2.5 rounded-full px-3 py-1.5 text-xs text-ink-soft transition
    hover:bg-surface hover:text-ink disabled:opacity-40;
}
</style>
