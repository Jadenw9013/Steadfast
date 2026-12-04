import { getCurrentDbUser } from "@/lib/auth/roles";
import { getClientShoppingList } from "@/lib/queries/shopping-list";
import { ShoppingList } from "@/components/client/shopping-list";
import { redirect } from "next/navigation";

export const metadata = { title: "Shopping list | Steadfast" };

export default async function ClientShoppingListPage() {
  const user = await getCurrentDbUser();
  if (user.activeRole !== "CLIENT") redirect("/coach/dashboard");
  if (user.isDeactivated) redirect("/account-deletion-pending");
  const data = await getClientShoppingList(user.id);
  return <ShoppingList key={`${user.id}:${data.planId ?? "empty"}`} data={data} />;
}
