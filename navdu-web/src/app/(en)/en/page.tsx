import HomePage, { homeMetadata } from "@/views/HomePage";

export async function generateMetadata() {
  return homeMetadata("en");
}

export default function Page() {
  return <HomePage lang="en" />;
}
