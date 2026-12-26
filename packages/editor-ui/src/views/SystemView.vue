<script setup lang="ts">
/**
 * System information: what runs, its content model and how much content there
 * is, without shell access. Read-only except "Copy report", which copies the
 * page as text for a bug report.
 */

import { computed, onMounted, ref } from "vue";
import { ArrowRight } from "@lucide/vue";

import { api, messageOf, type ProblemLine, type SystemInfo } from "@/api";
import PageHeader from "@/components/PageHeader.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import { absoluteTime, formatBytes, formatDuration } from "@/lib/format";
import { plural, t, type Text } from "@/lib/language";
import { inLanguage } from "@/lib/messages";
import { useToast } from "@/stores/toast";

const toast = useToast();

const info = ref<SystemInfo | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    info.value = await api.system();
  } catch (error) {
    loadError.value = messageOf(error, t("Something went wrong."));
  } finally {
    loading.value = false;
  }
}

onMounted(load);

/**
 * `richText` → "Rich text". Derived, so a new field kind needs no edit here;
 * only initialisms need a table.
 */
const INITIALISMS: Record<string, string> = { url: "URL", id: "ID" };

function kindLabel(kind: string): string {
  if (INITIALISMS[kind]) return INITIALISMS[kind];
  const words = kind.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const busiestKind = computed(() =>
  Math.max(1, ...(info.value?.schema.kinds ?? []).map((item) => item.count)),
);

const labels = computed(() => {
  const map = new Map<string, string>();
  for (const item of info.value?.schema.collections ?? []) map.set(`collection:${item.name}`, item.label);
  for (const item of info.value?.schema.singletons ?? []) {
    map.set(`singleton:${item.name}`, item.label);
  }
  return map;
});

function collectionLabel(name: string): string {
  return labels.value.get(`collection:${name}`) ?? name;
}

/** The fields of a log line as `key=value`, as the log writes them. */
const fieldsOf = (line: ProblemLine): string =>
  Object.entries(line.fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(" ");

/** The report carries the newest ones; the page shows all that Mica keeps. */
const REPORTED_PROBLEMS = 20;
const REPORTED_PREVIEW_LINES = 10;

/** The word carries the state; the dot of the status pill only repeats it (brand guide). */
const PREVIEW = {
  live: { word: "Live", variant: "status-success" },
  starting: { word: "Starting", variant: "status-busy" },
  stopped: { word: "Stopped", variant: "status-error" },
  off: { word: "None", variant: "" },
} as const satisfies Record<string, { word: Text; variant: string }>;

/** The word carries the state of a plugin; the dot only repeats it. */
const PLUGIN = {
  loaded: { word: "On", variant: "status-success" },
  "not-permitted": { word: "Not allowed", variant: "status-warning" },
  "not-installed": { word: "Not installed", variant: "status-error" },
  failed: { word: "Off", variant: "status-error" },
} as const satisfies Record<string, { word: Text; variant: string }>;

const showPlugins = computed(() => !!info.value && (info.value.plugins.items.length > 0 || !!info.value.plugins.permitted?.length));

/** The report a support request should carry, as plain text. In English in each language: another person reads it. */
function report(): string {
  const data = info.value;
  if (!data) return "";

  const lines = [
    `Mica ${data.cms.version} (${data.cms.mode})`,
    `Node ${data.cms.node} on ${data.cms.platform}, up ${formatDuration(data.cms.uptimeSeconds)}`,
    `Schema — ${data.schema.totals.collections} collections, ` +
      `${data.schema.totals.singletons} singletons, ${data.schema.totals.total} fields`,
    `Repository ${data.repository.url ?? data.repository.origin}` +
      (data.repository.branch ? ` (branch ${data.repository.branch})` : ""),
    `Working tree ${data.repository.owner === "managed" ? "Mica's own clone" : "the developer's checkout"}` +
      (data.repository.head ? `, at ${data.repository.head.slice(0, 7)}` : ""),
    `Repository holds ${data.repository.entries} entries and ` +
      `${data.repository.media.files} media files (${data.repository.media.readable})`,
    ...(data.repository.volume
      ? [`Data volume ${formatBytes(data.repository.volume.freeBytes)} free of ${formatBytes(data.repository.volume.totalBytes)}`]
      : []),
    ...(data.repository.sync
      ? [
          `Last sync ${data.repository.sync.lastSyncAt ?? "never"}` +
            (data.repository.sync.error ? `, failing since ${data.repository.sync.error.since}: ${data.repository.sync.error.message}` : ""),
          ...(data.repository.sync.refused ? [`Last publication refused: ${data.repository.sync.refused.reason}`] : []),
        ]
      : []),
    `Base URL ${data.deployment.baseUrl}`,
    `Content model ${data.deployment.schemaOrigin}`,
    `Content root ${data.deployment.contentRoot}`,
    `Authentication ${data.deployment.auth}`,
    `Admission ${data.deployment.admission ?? "none"}`,
    `Preview ${data.preview.state}${data.preview.detail ? `: ${data.preview.detail}` : ""}`,
    ...(data.preview.lines ?? []).slice(-REPORTED_PREVIEW_LINES).map((line) => `  ${line}`),
    ...(data.plugins.permitted ? [`Plugins allowed ${data.plugins.permitted.join(", ") || "none"}`] : []),
    ...data.plugins.items.map(
      (item) =>
        `Plugin ${item.name} (${item.package}${item.version ? ` ${item.version}` : ""}) ${item.state}` + (item.problem ? `: ${item.problem}` : ""),
    ),
    "",
    data.problems.length ? `Last warnings and errors, the newest first:` : "No warnings or errors since Mica started.",
    ...data.problems.slice(0, REPORTED_PROBLEMS).map((line) => `${line.time} ${line.level} ${line.message}${Object.keys(line.fields).length ? ` ${fieldsOf(line)}` : ""}`),
  ];

  return lines.join("\n");
}

async function copyReport(): Promise<void> {
  try {
    // Absent on an insecure origin, which a self-hosted CMS may well be.
    await navigator.clipboard.writeText(report());
    toast.success(t("Report copied to the clipboard."));
  } catch {
    toast.error(t("Could not copy. Select the values you need instead."));
  }
}
</script>

<template>
  <PageHeader
    :title="t('System')"
    :subtitle="info ? `Mica ${info.cms.version} · ${info.cms.mode}` : null"
  >
    <button type="button" class="btn-ghost" :disabled="loading" @click="load">{{ t("Refresh") }}</button>
    <button type="button" class="btn-secondary" :disabled="!info" @click="copyReport">
      {{ t("Copy report") }}
    </button>
  </PageHeader>

  <div class="mx-auto max-w-5xl space-y-6 px-4 py-5 pb-12 sm:px-6">
    <StatusNotice v-if="loading" kind="loading" />

    <StatusNotice v-else-if="loadError" kind="error" :title="t('The system information could not be loaded')" :message="loadError" @retry="load" />

    <template v-else-if="info">
      <!-- ------------------------------------------------------ at a glance -->

      <section aria-labelledby="glance-heading">
        <h2 id="glance-heading" class="sr-only">{{ t("At a glance") }}</h2>

        <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="card p-4">
            <dt class="text-sm text-muted">{{ t("Version") }}</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">{{ info.cms.version }}</dd>
            <dd class="mt-1 text-xs text-muted">{{ info.cms.mode }}</dd>
          </div>

          <div class="card p-4">
            <dt class="text-sm text-muted">{{ t("Uptime") }}</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ formatDuration(info.cms.uptimeSeconds) }}
            </dd>
            <dd class="mt-1 text-xs text-muted">
              <!-- Absolute, not relative: "up 1 min, since 1 minute ago" says
                   the same thing twice, and the start time is the useful half. -->
              <time :datetime="info.cms.startedAt">{{ absoluteTime(info.cms.startedAt) }}</time>
            </dd>
          </div>

          <div class="card p-4">
            <dt class="text-sm text-muted">{{ t("Content model") }}</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ info.schema.totals.total }}
            </dd>
            <dd class="mt-1 text-xs text-muted">
              {{ t("fields in {collections} collections, {singletons} singletons", { collections: info.schema.totals.collections, singletons: info.schema.totals.singletons }) }}
            </dd>
          </div>

          <div class="card p-4">
            <dt class="text-sm text-muted">{{ t("In the repository") }}</dt>
            <dd class="mt-1 text-2xl font-semibold tabular-nums">
              {{ info.repository.entries }}
            </dd>
            <dd class="mt-1 text-xs text-muted">
              {{ t("entries · {count} media files", { count: info.repository.media.files }) }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- ------------------------------------------------ warnings and errors -->

      <section class="card p-4" aria-labelledby="problems-heading">
        <h2 id="problems-heading" class="text-sm font-semibold">{{ t("Warnings and errors") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("The last ones of this Mica since it started, the newest first. They stay in memory only, and email addresses are hidden.") }}
        </p>
        <p v-if="info.problems.length === 0" class="mt-3 text-sm text-muted">{{ t("No warnings or errors since Mica started.") }}</p>
        <ol v-else class="mt-3 max-h-96 divide-y divide-line overflow-y-auto" tabindex="0" :aria-label="t('Warnings and errors, the newest first')">
          <li v-for="(line, index) in info.problems" :key="index" class="py-2.5 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <span :class="['status', line.level === 'error' ? 'status-error' : 'status-warning']">{{ line.level === "error" ? t("Error") : t("Warning") }}</span>
              <time :datetime="line.time" class="text-xs text-muted tabular-nums">{{ absoluteTime(line.time) }}</time>
            </div>
            <p class="mt-1">{{ line.message }}</p>
            <p v-if="Object.keys(line.fields).length" class="mt-0.5 font-mono text-xs text-muted [overflow-wrap:anywhere]">
              {{ fieldsOf(line) }}
            </p>
          </li>
        </ol>
      </section>

      <!-- ----------------------------------------------------------- preview -->

      <section class="card p-4" aria-labelledby="preview-heading">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="preview-heading" class="text-sm font-semibold">{{ t("Preview") }}</h2>
          <span :class="['status', PREVIEW[info.preview.state].variant]">{{ t(PREVIEW[info.preview.state].word) }}</span>
        </div>
        <p v-if="info.preview.detail" class="mt-2 text-sm">{{ inLanguage(info.preview.detail) }}</p>
        <template v-if="info.preview.lines?.length">
          <p class="mt-3 text-xs text-muted">{{ t("Its last lines, the newest at the end:") }}</p>
          <pre class="mt-1 max-h-72 overflow-auto rounded-sm bg-subtle p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]" tabindex="0">{{ info.preview.lines.join("\n") }}</pre>
        </template>
      </section>

      <!-- --------------------------------------------------------- plugins -->

      <section v-if="showPlugins" class="card p-4" aria-labelledby="plugins-heading">
        <h2 id="plugins-heading" class="text-sm font-semibold">{{ t("Plugins") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("Plugins are experimental. This list has the ones that the content model names. A plugin runs inside Mica, with Mica's rights. The hosts and the variables below are what it declares: Mica shows them, and does not limit the plugin to them.") }}
        </p>
        <p class="mt-2 text-xs text-muted">
          <template v-if="info.plugins.permitted">
            {{ t("Allowed by the operator (MICA_PLUGINS):") }}
            <span class="mono">{{ info.plugins.permitted.join(", ") || t("none") }}</span>
          </template>
          <template v-else>{{ t("Loaded from the packages of the project.") }}</template>
        </p>

        <ul class="mt-3 divide-y divide-line">
          <li v-for="item in info.plugins.items" :key="item.name" class="py-2.5 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-medium">{{ item.name }}</span>
              <span :class="['status', PLUGIN[item.state].variant]">{{ t(PLUGIN[item.state].word) }}</span>
              <span class="mono text-muted">{{ item.package }}<template v-if="item.version"> {{ item.version }}</template></span>
            </div>
            <p v-if="item.problem" class="mt-1 text-xs">{{ item.problem }}</p>
            <dl v-if="item.state === 'loaded' || item.env.length" class="spec mt-2">
              <div>
                <dt>{{ t("Calls") }}</dt>
                <dd class="mono">{{ item.hosts.join(", ") || t("no hosts") }}</dd>
              </div>
              <div>
                <dt>{{ t("Reads") }}</dt>
                <dd class="mono">
                  <template v-if="!item.env.length">{{ t("no variables") }}</template>
                  <template v-for="(variable, index) in item.env" :key="variable.name">
                    {{ index > 0 ? ", " : "" }}{{ variable.name }}<span v-if="!variable.set" class="text-danger"> {{ t("(not set)") }}</span>
                  </template>
                </dd>
              </div>
              <div>
                <dt>{{ t("Provides") }}</dt>
                <dd>{{ item.provides.join(", ") || t("nothing") }}</dd>
              </div>
            </dl>
          </li>
        </ul>
      </section>

      <!-- --------------------------------------------------- content model -->

      <div v-if="info.schema.warning" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">{{ t("A newer content model cannot be read") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ t("Mica shows the content with the model below, and refuses saves, uploads and Publish until it can read the new one: a restart or an upgrade of Mica. {reason}", { reason: info.schema.warning }) }}
        </p>
      </div>

      <section class="card p-4" aria-labelledby="model-heading">
        <h2 id="model-heading" class="text-sm font-semibold">{{ t("Content model") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("The model in use, from .mica/schema.json. Mica loads a new one when that file changes. The same file describes the model to the Astro build, so the editor and the website cannot disagree about it.") }}
        </p>

        <dl class="spec mt-3">
          <div>
            <dt>{{ t("Required fields") }}</dt>
            <dd class="tabular-nums">
              {{ t("{count} of {total}", { count: info.schema.totals.required, total: info.schema.totals.total }) }}
            </dd>
          </div>
        </dl>

        <h3 class="mt-5 text-xs font-semibold uppercase tracking-wider text-muted">{{ t("Field types") }}</h3>
        <ul class="mt-2 space-y-1.5">
          <li v-for="item in info.schema.kinds" :key="item.kind" class="flex items-center gap-3 text-sm">
            <span class="w-28 shrink-0 truncate">{{ kindLabel(item.kind) }}</span>
            <span class="h-1.5 min-w-0 flex-1 rounded-full bg-canvas" aria-hidden="true">
              <span
                class="block h-full rounded-full bg-accent/60"
                :style="{ width: `${(item.count / busiestKind) * 100}%` }"
              />
            </span>
            <span class="w-8 shrink-0 text-right text-xs tabular-nums text-muted">
              {{ item.count }}
            </span>
          </li>
        </ul>
      </section>

      <!-- ---------------------------------------------------- collections -->

      <section class="card overflow-hidden" aria-labelledby="collections-heading">
        <h2 id="collections-heading" class="border-b border-line px-4 py-3 text-sm font-semibold">
          {{ t("Collections") }}
        </h2>

        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <caption class="sr-only">{{ t("Collections in the content model, with their entry counts") }}</caption>
            <thead>
              <tr class="border-b border-line text-left text-xs text-muted">
                <th scope="col" class="px-4 py-2 font-medium">{{ t("Collection") }}</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">{{ t("Entries") }}</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">{{ t("Fields") }}</th>
                <th scope="col" class="hidden px-4 py-2 font-medium sm:table-cell">{{ t("Title / ID") }}</th>
                <th scope="col" class="hidden px-4 py-2 font-medium sm:table-cell">{{ t("Ordering") }}</th>
              </tr>
            </thead>

            <tbody class="divide-y divide-line">
              <tr v-for="item in info.schema.collections" :key="item.name">
                <td class="px-4 py-2.5">
                  <RouterLink
                    :to="{ name: 'collection', params: { collection: item.name } }"
                    class="font-medium hover:text-accent"
                  >
                    {{ item.label }}
                  </RouterLink>
                  <span class="mono block text-muted">{{ item.name }}</span>
                </td>

                <td class="px-4 py-2.5 text-right tabular-nums">{{ item.entries }}</td>

                <td class="px-4 py-2.5 text-right tabular-nums">
                  {{ item.fields.top }}
                  <span v-if="item.fields.total > item.fields.top" class="block text-xs text-muted">
                    {{ t("{count} with nested", { count: item.fields.total }) }}
                  </span>
                </td>

                <td class="mono hidden px-4 py-2.5 text-muted sm:table-cell">
                  {{ item.titleField ?? "—" }} / {{ item.idField ?? "—" }}
                </td>

                <td class="hidden px-4 py-2.5 text-xs text-muted sm:table-cell">
                  {{ item.sortable ? t("Manual") : t("Automatic") }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ----------------------------------------------------- singletons -->

      <section
        v-if="info.schema.singletons.length"
        class="card p-4"
        aria-labelledby="singletons-heading"
      >
        <h2 id="singletons-heading" class="text-sm font-semibold">{{ t("Singletons") }}</h2>

        <dl class="spec mt-3">
          <div v-for="item in info.schema.singletons" :key="item.name">
            <dt>
              <RouterLink
                :to="{ name: 'singleton', params: { name: item.name } }"
                class="hover:text-accent"
              >
                {{ item.label }}
              </RouterLink>
            </dt>
            <dd class="tabular-nums">
              {{ plural(item.fields.top, "{count} field", "{count} fields") }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- ------------------------------------------------------ relations -->

      <section v-if="info.schema.relations.length" class="card p-4" aria-labelledby="relations-heading">
        <h2 id="relations-heading" class="text-sm font-semibold">{{ t("Relations") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("Deleting an entry that is referenced here is warned about before it happens.") }}
        </p>

        <ul class="mt-3 space-y-1.5 text-sm">
          <li
            v-for="edge in info.schema.relations"
            :key="`${edge.fromType}:${edge.from}.${edge.path}`"
            class="flex flex-wrap items-baseline gap-x-2"
          >
            <span class="font-medium">
              {{ labels.get(`${edge.fromType}:${edge.from}`) ?? edge.from }}
            </span>
            <span class="mono text-muted">{{ edge.path }}</span>
            <ArrowRight :size="14" class="text-muted" aria-hidden="true" />
            <span>{{ collectionLabel(edge.to) }}</span>
            <span v-if="edge.multiple" class="badge bg-accent-soft text-accent">{{ t("many") }}</span>
          </li>
        </ul>
      </section>

      <!-- ----------------------------------------------------- repository -->

      <section class="card p-4" aria-labelledby="repository-heading">
        <h2 id="repository-heading" class="text-sm font-semibold">{{ t("Content repository") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("The source of truth for the website. Everything here is a file under version control, so the site can be rebuilt from it without this server.") }}
        </p>

        <p
          v-if="info.repository.sync?.refused"
          class="mt-3 rounded-md border border-danger/15 bg-danger-soft px-4 py-3 text-xs text-danger"
        >
          {{ t("The repository refused the last publication: {reason}", { reason: info.repository.sync.refused.reason }) }}
        </p>

        <dl class="spec mt-3">
          <div v-if="info.repository.url">
            <dt>{{ t("Remote") }}</dt>
            <dd class="mono">{{ info.repository.url }}</dd>
          </div>
          <div v-if="info.repository.branch">
            <dt>{{ t("Branch") }}</dt>
            <dd class="mono">
              {{ info.repository.head ? t("{branch} at {revision}", { branch: info.repository.branch, revision: info.repository.head.slice(0, 7) }) : info.repository.branch }}
            </dd>
          </div>
          <div>
            <dt>{{ t("Working tree") }}</dt>
            <dd class="mono">{{ info.repository.origin }}</dd>
          </div>
          <div v-if="info.repository.sync">
            <dt>{{ t("Last sync") }}</dt>
            <dd>
              {{ info.repository.sync.lastSyncAt ? absoluteTime(info.repository.sync.lastSyncAt) : t("not yet") }}
              <span v-if="info.repository.sync.error" class="text-danger">
                {{ t("— failing since {time}: {reason}", { time: absoluteTime(info.repository.sync.error.since), reason: info.repository.sync.error.message }) }}
              </span>
            </dd>
          </div>
          <div v-if="info.repository.volume">
            <dt>{{ t("Data volume") }}</dt>
            <dd class="tabular-nums">
              {{ t("{free} free of {total}", { free: formatBytes(info.repository.volume.freeBytes), total: formatBytes(info.repository.volume.totalBytes) }) }}
            </dd>
          </div>
          <div>
            <dt>{{ t("Entries") }}</dt>
            <dd class="tabular-nums">{{ info.repository.entries }}</dd>
          </div>
          <div>
            <dt>{{ t("Media") }}</dt>
            <dd class="tabular-nums">
              {{ plural(info.repository.media.files, "{count} file", "{count} files") }} · {{ info.repository.media.readable }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- ----------------------------------------------------- deployment -->

      <section class="card p-4" aria-labelledby="deployment-heading">
        <h2 id="deployment-heading" class="text-sm font-semibold">{{ t("Deployment") }}</h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("How this Mica is configured. Secrets are never shown — only whether they are set.") }}
        </p>

        <dl class="spec mt-3">
          <div>
            <dt>{{ t("Base URL") }}</dt>
            <dd class="mono">{{ info.deployment.baseUrl }}</dd>
          </div>
          <div>
            <dt>{{ t("Content model") }}</dt>
            <dd class="mono">{{ info.deployment.schemaOrigin }}</dd>
          </div>
          <div v-if="info.deployment.contentRoot">
            <dt>{{ t("Content root") }}</dt>
            <dd class="mono">{{ info.deployment.contentRoot }}</dd>
          </div>
          <div>
            <dt>{{ t("Runtime") }}</dt>
            <dd>{{ t("{runtime} on {platform}", { runtime: info.cms.node, platform: info.cms.platform }) }}</dd>
          </div>
          <div>
            <dt>{{ t("Memory in use") }}</dt>
            <dd class="tabular-nums">{{ formatBytes(info.deployment.memoryBytes) }}</dd>
          </div>
          <div>
            <dt>{{ t("Upload limit") }}</dt>
            <dd class="tabular-nums">{{ info.deployment.maxUploadReadable }}</dd>
          </div>
          <div>
            <dt>{{ t("Authentication") }}</dt>
            <dd class="mono">{{ info.deployment.auth }}</dd>
          </div>
          <div v-if="info.deployment.admission">
            <dt>{{ t("Who may edit") }}</dt>
            <dd class="mono">{{ info.deployment.admission }}</dd>
          </div>
          <div v-for="fact in info.deployment.facts" :key="fact.label">
            <dt>{{ fact.label }}</dt>
            <dd class="tabular-nums">{{ fact.value }}</dd>
          </div>
          <div>
            <dt>{{ t("Trust proxy headers") }}</dt>
            <dd>{{ info.deployment.trustProxy ? t("Yes") : t("No") }}</dd>
          </div>
          <div v-if="info.deployment.adminOrigins.length">
            <dt>{{ t("Extra admin origins") }}</dt>
            <dd class="mono">{{ info.deployment.adminOrigins.join(", ") }}</dd>
          </div>
          <div>
            <dt>{{ t("Log level") }}</dt>
            <dd>{{ info.deployment.logLevel }}</dd>
          </div>
        </dl>
      </section>
    </template>
  </div>
</template>

<style scoped>
@reference "../style.css";

/* Term/value rows: the page is mostly these, so they are worth a class. */
.spec {
  @apply divide-y divide-line text-sm;
}

.spec > div {
  @apply flex items-baseline justify-between gap-6 py-1.5;
}

.spec dt {
  @apply shrink-0 text-muted;
}

.spec dd {
  @apply min-w-0 text-right;
}

.mono {
  @apply font-mono text-xs break-all;
}
</style>
