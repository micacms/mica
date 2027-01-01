<script setup lang="ts">
/**
 * The saved changes that are not on the website yet, and Publish. The review
 * itself is `usePublishReview`; the conflicts of Mica's own clone are
 * `SyncConflicts`. `owner` changes only the developer details, not the words.
 */

import { computed, onMounted } from "vue";
import { RefreshCw } from "@lucide/vue";

import type { FileChange } from "@/api";
import ChangeComparison from "@/components/ChangeComparison.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import DeveloperDetails from "@/components/DeveloperDetails.vue";
import ModelNotice from "@/components/ModelNotice.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import SyncConflicts from "@/components/SyncConflicts.vue";
import Words from "@/components/Words.vue";
import { useAdviceCounts } from "@/composables/useAdvice";
import { usePublishReview } from "@/composables/usePublishReview";
import { toCheck } from "@/lib/advice";
import type { Edit } from "@/lib/edits";
import { absoluteTime, relativeTime } from "@/lib/format";
import { plural, t, type Text } from "@/lib/language";
import { inLanguage } from "@/lib/messages";
import { useStaging } from "@/stores/staging";

const staging = useStaging();
const {
  status,
  edits,
  loading,
  publishing,
  pushing,
  syncing,
  discarding,
  discardTarget,
  published,
  pendingPush,
  problems,
  blocked,
  labelOf,
  neededKeys,
  fixLink,
  selected,
  chosen,
  selectable,
  toggle,
  selectAll,
  summary,
  comparisons,
  observeComparison,
  fieldsFor,
  isTree,
  waitingToSend,
  otherWork,
  detached,
  canPublish,
  refresh,
  publish,
  retryPush,
  discard,
  syncNow,
} = usePublishReview();

/** Advice of plugins about each change. It never blocks one. */
const adviceCounts = useAdviceCounts(edits);

/** Work that did not reach the website is named in a notice above the list, so the empty list must not say that the website has everything. */
const waitsElsewhere = computed(() => waitingToSend.value || otherWork.value > 0 || !!sync.value?.pendingPush);

const sync = computed(() => status.value?.sync ?? null);

onMounted(refresh);

const stateWord: Record<Edit["state"], Text> = {
  new: "New",
  changed: "Changed",
  removed: "Will be removed",
};

const kindWord: Record<FileChange["kind"], Text> = {
  create: "Added",
  update: "Changed",
  delete: "Removed",
};

function short(revision: string): string {
  return /^[0-9a-f]{20,}$/i.test(revision) ? revision.slice(0, 7) : revision;
}
</script>

<template>
  <PageHeader :title="t('Changes')" :subtitle="t('Saved changes that are not on the website yet')">
    <button type="button" class="btn-ghost px-2" :disabled="loading" @click="refresh">
      <RefreshCw :size="16" aria-hidden="true" />
      <span class="sr-only">{{ t("Refresh the list of changes") }}</span>
    </button>
  </PageHeader>

  <div class="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
    <StatusNotice v-if="loading" kind="loading" />

    <!-- An old list is not the pending changes: Publish would be refused for it. -->
    <StatusNotice v-else-if="staging.error.value" kind="error" :title="t('The changes could not be loaded')" :message="staging.error.value" @retry="refresh" />

    <template v-else-if="status">
      <div v-if="published" role="status" class="rounded-md border border-success/15 bg-success-soft p-4">
        <p class="text-sm font-medium text-success">{{ t("Published") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ t("Your website is being rebuilt now. This usually takes a few minutes.") }}
        </p>
        <ul v-if="published.pages.length" class="mt-2 space-y-1 text-sm">
          <li v-for="item in published.pages" :key="item.href">
            <a :href="item.href" target="_blank" rel="noopener noreferrer" class="font-medium text-accent underline underline-offset-2">
              {{ t("Open {title} on the website", { title: item.label }) }}<span class="sr-only"> {{ t("(opens a new tab)") }}</span>
            </a>
          </li>
        </ul>
        <DeveloperDetails v-if="published.revision">
          <p><Words text="Commit {revision}."><template #revision><span class="font-mono">{{ short(published.revision) }}</span></template></Words></p>
        </DeveloperDetails>
      </div>

      <ModelNotice />

      <!-- Publishing unavailable: still an honest, read-only list. -->
      <div
        v-if="!status.publish.enabled"
        class="rounded-md border border-line bg-subtle p-4 text-sm text-muted"
      >
        <p class="font-medium text-ink">{{ t("Publishing is not available here") }}</p>
        <p class="mt-1">{{ inLanguage(status.publish.reason ?? "") }}</p>
      </div>

      <!-- Mica's own clone: shown only when something needs attention. -->
      <template v-if="sync">
        <div v-if="sync.error" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
          <p class="text-sm font-medium text-warning">{{ t("Mica cannot bring in the website's latest version since {time}", { time: absoluteTime(sync.error.since) }) }}</p>
          <p class="mt-1 text-xs text-muted">
            {{ t("You can go on saving. Mica tries again every minute. If this stays, tell the person who runs Mica: {reason}", { reason: sync.error.message }) }}
          </p>
          <button type="button" class="btn-secondary mt-2.5" :disabled="syncing" @click="syncNow">
            {{ syncing ? t("Trying…") : t("Try again") }}
          </button>
        </div>

        <div v-if="sync.pendingPush" role="status" class="rounded-md border border-line bg-subtle p-4">
          <p class="text-sm font-medium">{{ t("Published in Mica, not on the website yet") }}</p>
          <p class="mt-1 text-xs text-muted">
            {{ t("Mica tries again every minute. If this stays, tell the person who runs Mica: {reason}", { reason: sync.pendingPush.reason }) }}
          </p>
        </div>

        <div v-if="sync.refused" role="alert" class="rounded-md border border-danger/15 bg-danger-soft p-4">
          <p class="text-sm font-medium text-danger">{{ t("The last publication was refused") }}</p>
          <p class="mt-1 text-xs text-muted">
            {{ t("Its changes are listed below again. Tell the person who runs Mica: {reason}", { reason: sync.refused.reason }) }}
          </p>
        </div>

        <SyncConflicts :conflicts="sync.conflicts" :refresh="refresh" />
      </template>

      <!-- The developer's checkout: a publication that did not reach the website. -->
      <div v-if="waitingToSend" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">{{ t("Published here, but not sent to the website yet") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ pendingPush?.pushError ?? t("Try again to send it. Nothing is published twice.") }}
        </p>
        <button type="button" class="btn-secondary mt-2.5" :disabled="pushing" @click="retryPush">
          {{ pushing ? t("Sending…") : t("Try again") }}
        </button>
        <DeveloperDetails>
          <p><Words text='The commit is in your checkout. "Try again" runs {command} and never commits again.'><template #command><code>git push</code></template></Words></p>
        </DeveloperDetails>
      </div>

      <div v-if="detached" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">{{ t("Publishing waits for the developer") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ t("The content folder is not ready to publish yet. You can go on saving. Ask the developer to set it up, then publish.") }}
        </p>
        <DeveloperDetails>
          <p>
            <Words
              :text="detached.superproject
                ? 'The content submodule at {path} is on a detached HEAD, so a commit would be on no branch. Check out the branch with {command}, then publish.'
                : 'The repository at {path} is on a detached HEAD, so a commit would be on no branch. Check out the branch with {command}, then publish.'"
            >
              <template #path><code>{{ detached.repository }}</code></template>
              <template #command><code>{{ detached.command }}</code></template>
            </Words>
          </p>
        </DeveloperDetails>
      </div>

      <div v-if="otherWork > 0" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">{{ t("Publishing waits for other work") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ plural(
            otherWork,
            "This copy of the website has {count} change that was not made in Mica and is not on the website yet. Publishing would send it too.",
            "This copy of the website has {count} changes that were not made in Mica and are not on the website yet. Publishing would send them too.",
          ) }}
        </p>
        <DeveloperDetails>
          <p>
            <Words
              :text="otherWork === 1
                ? '{count} commit on this branch is on no remote. Push it with {command}, or move it to another branch. Then publish.'
                : '{count} commits on this branch are on no remote. Push them with {command}, or move them to another branch. Then publish.'"
              :values="{ count: otherWork }"
            >
              <template #command><code>git push</code></template>
            </Words>
          </p>
        </DeveloperDetails>
      </div>

      <div v-if="status.ignored.length > 0" role="alert" class="rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">{{ t("Some saved content never reaches the website") }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ t("The website's setup leaves it out of every publication, so it is not in the list below. It stays saved. Ask the developer to include it.") }}
        </p>
        <DeveloperDetails>
          <p><Words text="A {file} rule matches these paths in the content folder, so Git never commits them:"><template #file><code>.gitignore</code></template></Words></p>
          <ul class="list-inside list-disc">
            <li v-for="path in status.ignored" :key="path"><code>{{ path }}</code></li>
          </ul>
          <p>{{ t("Remove the rule, or move the content out of its reach.") }}</p>
        </DeveloperDetails>
      </div>

      <div
        v-if="!status.validation.ok"
        role="alert"
        class="rounded-md border border-danger/15 bg-danger-soft p-4"
      >
        <p class="text-sm font-medium text-danger">{{ t("Some changes cannot be published yet") }}</p>
        <p class="mt-1 text-xs text-muted">{{ t("Fix them, or publish the other changes without them.") }}</p>
        <ul class="mt-1.5 space-y-1 text-xs text-danger">
          <li v-for="problem in status.validation.problems" :key="problem.path">
            <span class="font-medium">{{ inLanguage(problem.label) }}</span>
            <template v-for="(issue, index) in problem.issues" :key="index">
              {{ index === 0 ? "—" : ";" }}
              <RouterLink
                v-if="fixLink(problem.path, issue.path)"
                :to="fixLink(problem.path, issue.path)!"
                class="underline underline-offset-2 hover:no-underline"
              >
                {{ inLanguage(issue.message) }}
              </RouterLink>
              <template v-else>{{ inLanguage(issue.message) }}</template>
            </template>
          </li>
        </ul>
      </div>

      <div v-if="edits.length === 0" class="card p-8 text-center">
        <p class="text-sm font-medium">{{ waitsElsewhere ? t("No saved changes in Mica") : t("Nothing waiting to be published") }}</p>
        <p class="mt-1 text-sm text-muted">
          {{
            waitsElsewhere
              ? t("Saved changes collect here until somebody publishes them.")
              : t("Saved changes collect here until somebody publishes them. Right now the website has everything.")
          }}
        </p>
      </div>

      <section v-else aria-labelledby="changes-heading" class="space-y-2">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="changes-heading" class="text-sm font-semibold">
            {{ plural(edits.length, "{count} saved change", "{count} saved changes") }}
          </h2>
          <div v-if="status.publish.enabled && selectable.length > 1" class="flex gap-1">
            <button type="button" class="btn-ghost text-xs" @click="selectAll(true)">{{ t("Select all") }}</button>
            <button type="button" class="btn-ghost text-xs" @click="selectAll(false)">{{ t("Select none") }}</button>
          </div>
        </div>

        <ul class="card divide-y divide-line">
          <li v-for="edit in edits" :key="edit.key" class="flex items-start gap-3 p-4">
            <input
              v-if="status.publish.enabled"
              :id="`publish-${edit.key}`"
              type="checkbox"
              class="mt-1 h-4 w-4 shrink-0"
              :checked="selected.has(edit.key)"
              :disabled="blocked.has(edit.key) || publishing"
              :aria-label="t('Publish {title}', { title: edit.label })"
              @change="toggle(edit.key)"
            />

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-x-2">
                <component
                  :is="edit.link ? 'RouterLink' : 'p'"
                  v-bind="edit.link ? { to: edit.link } : {}"
                  :class="['text-sm font-medium', edit.link && 'hover:underline']"
                >
                  {{ edit.label }}
                </component>
                <span
                  :class="[
                    'text-xs',
                    edit.state === 'removed' ? 'text-danger' : edit.state === 'new' ? 'text-success' : 'text-muted',
                  ]"
                >
                  {{ t(stateWord[edit.state]) }}
                </span>
                <span v-if="edit.savedAt" class="text-xs text-muted">
                  {{ t("· saved {time}", { time: relativeTime(edit.savedAt) }) }}
                </span>
                <span
                  v-if="edit.key.startsWith('media:') && edit.state === 'new' && !neededKeys.has(edit.key)"
                  class="text-xs font-medium text-warning"
                >
                  {{ t("· not in any field yet") }}
                </span>
                <span v-if="adviceCounts[edit.key]" class="text-xs text-muted">· {{ toCheck(adviceCounts[edit.key]!) }}</span>
              </div>

              <p v-if="problems.has(edit.key)" class="mt-1 text-xs text-danger">
                {{ t("Fix this first: {problems}", { problems: problems.get(edit.key)!.flatMap((problem) => problem.issues.map((issue) => inLanguage(issue.message))).join("; ") }) }}
              </p>
              <p v-else-if="blocked.has(edit.key)" class="mt-1 text-xs text-danger">
                {{ t("It uses something that must be fixed first.") }}
              </p>
              <p v-if="edit.needs.length > 0" class="mt-1 text-xs text-muted">
                {{ t("Published together with {names}, which it uses.", { names: edit.needs.map((key) => labelOf.get(key) ?? key).join(", ") }) }}
              </p>

              <!-- What the change does. Edits with a document get the
                   before/after view and no file paths; media and everything
                   else have only their files to show. -->
              <div v-if="edit.target" :ref="observeComparison(edit.key, edit.target)">
                <p v-if="!comparisons[edit.key] || comparisons[edit.key]?.loading" class="mt-2 text-xs text-muted">
                  {{ t("Comparing…") }}
                </p>
                <p v-else-if="comparisons[edit.key]?.error" class="mt-2 text-xs text-danger">
                  {{ comparisons[edit.key]?.error }}
                </p>
                <ChangeComparison
                  v-else-if="comparisons[edit.key]?.comparison"
                  :comparison="comparisons[edit.key]!.comparison!"
                  :fields="fieldsFor(edit.target)"
                />
              </div>

              <ul v-else class="mt-1 space-y-0.5">
                <li
                  v-for="change in edit.fileChanges"
                  :key="change.path"
                  class="flex items-baseline gap-2 text-xs text-muted"
                >
                  <span
                    :class="[
                      'w-16 shrink-0 font-mono text-[11px]',
                      change.kind === 'delete' ? 'text-danger' : change.kind === 'create' ? 'text-success' : '',
                    ]"
                  >
                    {{ t(kindWord[change.kind]) }}
                  </span>
                  <span class="break-all font-mono">{{ change.path }}</span>
                </li>
              </ul>
            </div>

            <button type="button" class="btn-ghost shrink-0 text-xs" @click="discardTarget = edit">
              {{ t("Discard") }}
            </button>
          </li>
        </ul>
      </section>

      <section v-if="edits.length > 0 && status.publish.enabled" class="card p-4" aria-labelledby="publish-heading">
        <h2 id="publish-heading" class="text-sm font-semibold">
          {{ chosen.length === 0 ? t("Choose the changes to publish") : plural(chosen.length, "Publish {count} change", "Publish {count} changes") }}
        </h2>
        <p class="mt-1 text-xs text-muted">
          {{ t("The website is rebuilt after you publish. Changes that you do not choose stay saved here.") }}
        </p>

        <form class="mt-3 space-y-2" @submit.prevent="canPublish && publish()">
          <label for="publish-summary" class="field-label">{{ t("Say what changed") }}</label>
          <div class="flex flex-wrap items-center gap-2">
            <input
              id="publish-summary"
              v-model="summary"
              type="text"
              class="input min-w-0 flex-1"
              maxlength="500"
              :disabled="publishing"
            />
            <button type="submit" class="btn-primary" :disabled="!canPublish">
              {{ publishing ? t("Publishing…") : t("Publish") }}
            </button>
          </div>
        </form>

        <DeveloperDetails>
          <p v-if="isTree">
            {{ t("One commit of the chosen files, pushed with your own Git configuration. The summary is the commit message.") }}
            <template v-if="status.branch">{{ t("Branch:") }} <span class="font-mono">{{ status.branch }}</span>.</template>
            <template v-if="status.head"> {{ t("The commit before it:") }} <span class="font-mono">{{ short(status.head) }}</span>.</template>
          </p>
          <p v-else>
            {{ t("One commit of the chosen files to the content repository, which starts your website's build. The summary is the commit message.") }}
          </p>
        </DeveloperDetails>
      </section>
    </template>

    <p v-else class="text-sm text-muted">{{ t("The list of changes could not be loaded. Reload to try again.") }}</p>
  </div>

  <ConfirmDialog
    :open="discardTarget !== null"
    :title="t('Discard the changes to “{title}”?', { title: discardTarget?.label ?? '' })"
    :confirm-label="t('Discard')"
    destructive
    :busy="discarding"
    @cancel="discardTarget = null"
    @confirm="discard"
  >
    <p>
      {{ t("This puts it back as it was before the changes: something new is deleted, and something changed or removed comes back. It cannot be undone.") }}
    </p>
  </ConfirmDialog>
</template>
