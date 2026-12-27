import { logout } from "./actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button className="min-h-11 rounded-xl border border-line bg-white px-4 font-medium text-action">
        خروج
      </button>
    </form>
  );
}
