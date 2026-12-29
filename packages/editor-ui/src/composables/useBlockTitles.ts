/** The titles of the entries that the cards of blocks name, by collection or reference set: "Tätsch", not "taetsch". */

import { onMounted, ref, watch } from "vue";

import { cardRelations, type BlockDefinitions, type TitleOf } from "@/lib/blocks";
import { entriesMade, entryOptions } from "@/lib/entry-options";
import { addressOf } from "@/lib/locales";
import { useSchema } from "@/stores/schema";

export function useBlockTitles(field: () => BlockDefinitions): TitleOf {
  const titles = ref(new Map<string, Map<string, string>>());
  const schema = useSchema();

  async function load(): Promise<void> {
    await Promise.all(
      cardRelations(field()).map(async (target) => {
        try {
          const options = await entryOptions(target, schema.reference(target) !== undefined, schema.collection(target)?.url, addressOf(schema.site.value?.locales));
          titles.value.set(target, new Map(options.map((option) => [option.id, option.title])));
        } catch {
          // The cards show the IDs; the relation field in the block says that the list did not load.
        }
      }),
    );
  }
  onMounted(load);
  watch(entriesMade, load);

  return (target, id) => titles.value.get(target)?.get(id);
}
