import { createInterface } from "node:readline";
import { prisma } from "../db";
import { setPassword } from "../auth/users";

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const writer = rl as unknown as { _writeToOutput: (s: string) => void };
    process.stdout.write(question);
    writer._writeToOutput = () => {};
    rl.question("", (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

try {
  const password = process.argv[2] ?? (await promptHidden("New password (min 10 chars): "));
  await setPassword(prisma, password);
  console.log("Password updated");
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
