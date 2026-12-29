import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { NotReady } from "../../../accounts/_ui/parts";
import { getServices, pick } from "../../../manage/data";
import { ActionForm } from "../../../manage/_ui/form";
import { saveRecipe } from "../../actions";
import { readStock } from "../../data";
import { readRecipes } from "../data";
import { RecipeFields } from "./fields";

export default async function RecipePage({ params }: PageProps<"/stock/recipes/[id]">) {
  const { id } = await params;
  const [items, services, me] = await Promise.all([readStock(), getServices(), requireOwner()]);
  if (!items) return <NotReady />;
  const service = pick(services, id);
  const lines = await readRecipes(service.id);
  const used = new Set(lines.map((l) => l.item_id));
  return (
    <ActionForm title={`مكونات ${service.name}`} action={saveRecipe.bind(null, service.id)} back="/stock/recipes">
      <RecipeFields
        eg={wordsOf(me.org).eg.recipe}
        cafe={me.org.activity === "cafe"}
        items={items.filter((i) => i.active || used.has(i.id)).map(({ id, name, unit }) => ({ id, name, unit }))}
        sizes={(service.sizes ?? []).map((c) => c.name)}
        extras={(service.extras ?? []).map((c) => c.name)}
        lines={lines}
      />
    </ActionForm>
  );
}
