import { logout } from "./actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button className="min-h-11 rounded-xl border border-current px-4 font-medium text-inherit">
        خروج
      </button>
    </form>
  );
}
