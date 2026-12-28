import { redirect } from "next/navigation";

/** Resume Studio is part of My profile now. Old links and bookmarks still work. */
export default function Studio() {
  redirect("/profile#resume");
}
