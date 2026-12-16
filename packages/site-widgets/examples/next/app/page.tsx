import { Embed } from "./embed";

export default function Page() {
  return (
    <main style={{ padding: 24 }}>
      <h1>Next.js example</h1>
      <p>Marketing embed below appears only after consent.</p>
      <Embed />
    </main>
  );
}
