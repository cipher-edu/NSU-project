import HomePage, { homeMetadata } from "@/views/HomePage";

export async function generateMetadata() {
  return homeMetadata("ru");
}

export default function Page() {
  return <HomePage lang="ru" />;
}
