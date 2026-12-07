import HomePage, { homeMetadata } from "@/views/HomePage";

export async function generateMetadata() {
  return homeMetadata("uz");
}

export default function Page() {
  return <HomePage lang="uz" />;
}
