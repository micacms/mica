<script setup lang="ts">
/**
 * Singleton editor: the shared form (`useDocumentEditor`) without the parts
 * that need an ID (no rename, no delete, no list). Settings save by
 * themselves (`useDocumentEditor`). `embedded`: in the overlay
 * form beside the live preview.
 */

import { computed, onMounted, provide, ref } from "vue";

import { uploadFolder, withEmptyValues } from "@micacms/core/internal";

import { api, type SingletonDetail } from "@/api";
import AdviceSummary from "@/components/AdviceSummary.vue";
import DocumentStatus from "@/components/DocumentStatus.vue";
import FieldList from "@/components/fields/FieldList.vue";
import IssueSummary from "@/components/IssueSummary.vue";
import LocaleSwitcher from "@/components/LocaleSwitcher.vue";
import KeptChangesNotice from "@/components/KeptChangesNotice.vue";
import ModelNotice from "@/components/ModelNotice.vue";
import PageHeader from "@/components/PageHeader.vue";
import PageLink from "@/components/PageLink.vue";
import PreviewLink from "@/components/PreviewLink.vue";
import ReadOnlyNotice from "@/components/ReadOnlyNotice.vue";
import SaveConflict from "@/components/SaveConflict.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import { useDocumentEditor } from "@/composables/useDocumentEditor";
import { provideAdvice } from "@/composables/useAdvice";
import { provideFormLocale } from "@/composables/useFormLocale";
import { addressOf, hasLocalizedFields } from "@/lib/locales";
import { usePreview } from "@/composables/usePreview";
import { usePreviewPage } from "@/composables/usePreviewPane";
import { formRootOf } from "@/lib/focus";
import { t } from "@/lib/language";
import { MEDIA_FOLDER } from "@/lib/media-folder";
import { pageHref } from "@/lib/pages";
import { useSchema } from "@/stores/schema";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

const props = defineProps<{ name: string; embedded?: boolean; focus?: string }>();
const formElement = ref<HTMLFormElement | null>(null);

provide(
  MEDIA_FOLDER,
  computed(() => uploadFolder(props.name)),
);

const schema = useSchema();
const staging = useStaging();
const toast = useToast();

const definition = computed(() => schema.singleton(props.name));
// For a site with locales: the language that the form shows.
const { form: formLocale, reveal: revealLocale } = provideFormLocale(() => definition.value?.fields);
const localized = computed(() => hasLocalizedFields(definition.value?.fields ?? {}));
/** The value of `{locale}` in the page's address: the page in the form's language. */
const addressLocale = computed(() => addressOf(schema.site.value?.locales, formLocale.value?.locale.value));
const page = computed(() => pageHref(definition.value?.page, undefined, undefined, addressLocale.value));
const devServer = usePreview();
const preview = computed(() =>
  devServer.address.value && definition.value?.url ? `${devServer.address.value}${pageHref(definition.value.url, undefined, undefined, addressLocale.value)}` : null,
);
// The overlay form shows a document of the main form's page: that page stays in the preview.
if (!props.embedded) usePreviewPage(preview, computed(() => !!definition.value?.url));

const doc = useDocumentEditor<SingletonDetail, { revision: string }>({
  kind: "settings",
  key: () => `singleton:${props.name}`,
  editKey: () => `singleton:${props.name}`,
  fields: () => definition.value?.fields,
  readOnly: () => !!definition.value?.readOnly,
  read: () => api.singletons.get(props.name),
  // A field added to the model since the file was written opens empty.
  values: (data) => withEmptyValues(definition.value?.fields ?? {}, data ?? {}),
  write: (data, basis) => api.singletons.save(props.name, data, basis.revision, basis.keepMine),
  saved: async (_result, auto) => {
    if (!auto) toast.success(t("Settings saved."));
    return true;
  },
  root: () => formRootOf(formElement.value),
});
const { values, loading, loadError, saving, busy, issues, failed, kept, pending, state } = doc;
const { state: conflict, theirs } = doc.conflict;
const advice = provideAdvice(() => ({ kind: "singleton", name: props.name }), doc.revision);

/**
 * These settings were changed on the website while they have a draft here:
 * Mica's own clone only.
 */
const websiteConflict = computed(() =>
  (staging.status.value?.sync?.conflicts ?? []).some(
    (item) => item.target?.kind === "singleton" && item.target.name === props.name,
  ),
);

onMounted(() => doc.open(props.embedded ? (props.focus ?? null) : undefined));

defineExpose({ atRisk: doc.atRisk });
</script>

<template>
  <template v-if="definition">
    <PageHeader :title="definition.label" :loading="loading" :embedded="embedded" form>
      <template v-if="!definition.readOnly && !loadError && !loading" #meta>
        <DocumentStatus :state="state" :edit="pending" :website-conflict="websiteConflict" @discarded="doc.reopen()" @retry="doc.retry()" @fix="doc.fix()" />
      </template>

      <PreviewLink v-if="preview && !embedded" :href="preview" />
      <PageLink v-if="page" :href="page" />
      <template v-if="!definition.readOnly && !loadError">
        <button v-if="failed" type="button" class="btn-secondary" :disabled="saving" :title="failed" @click="doc.retry()">
          {{ t("Try again") }}
        </button>
        <RouterLink v-if="pending" :to="{ name: 'changes' }" class="btn-primary">{{ t("Show changes") }}</RouterLink>
      </template>

      <template v-if="formLocale && localized && !loading && !loadError" #toolbar>
        <LocaleSwitcher :form="formLocale" :fields="definition.fields" :values="values" :issues="issues" />
      </template>
    </PageHeader>

    <div class="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <StatusNotice v-if="loading" kind="loading" />

      <StatusNotice v-else-if="loadError" kind="error" :title="t('These settings could not be loaded')" :message="loadError" @retry="doc.load" />

      <template v-else>
        <p v-if="definition.description" class="mb-5 text-sm text-muted">{{ definition.description }}</p>
        <ModelNotice v-if="!definition.readOnly" class="mb-5" />
        <ReadOnlyNotice v-if="definition.readOnly" :reason="definition.readOnly" />

        <div
          v-if="websiteConflict"
          role="alert"
          class="mb-5 rounded-md border border-warning/15 bg-warning-soft p-4"
        >
          <p class="text-sm font-medium text-warning">{{ t("These settings were changed on the website while you edited") }}</p>
          <p class="mt-1 text-xs text-muted">
            {{ t("Your saved version is kept. Choose which version to publish on the Changes page.") }}
          </p>
          <RouterLink :to="{ name: 'changes' }" class="btn-secondary mt-2.5 inline-flex">{{ t("Choose a version") }}</RouterLink>
        </div>

        <SaveConflict
          v-if="conflict !== 'none'"
          :state="conflict"
          :theirs="theirs?.data ?? null"
          :mine="values"
          :fields="definition.fields"
          :busy="saving"
          @keep="doc.save({ keepMine: true })"
          @take="doc.reopen(t('Loaded their version.'))"
        />

        <KeptChangesNotice v-if="kept.offered.value" :at="kept.offered.value.at" @restore="kept.restore()" @forget="kept.forget()" />
        <IssueSummary :issues="issues" />
        <AdviceSummary v-if="!definition.readOnly" :advice="advice" :fields="definition.fields" :values="values" />

        <form ref="formElement" novalidate @reveal-field="revealLocale" @submit.prevent="doc.autosave()" @focusout="doc.onLeave">
          <FieldList
            v-model="values"
            :fields="definition.fields"
            :issues="issues"
            :disabled="busy || !!definition.readOnly"
          />
          <button v-if="!definition.readOnly" type="submit" class="sr-only">{{ t("Save") }}</button>
        </form>
      </template>
    </div>
  </template>

  <div v-else class="p-8 text-center text-sm text-muted">
    {{ t('There are no settings called "{name}".', { name }) }}
  </div>
</template>
