import { CreateRoomForm } from "./create-room-form";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-4 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">모임보드</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          방을 만들고 링크를 공유하면, 회원가입 없이 팀원들의 가능 시간을 모으고
          할 일을 나눌 수 있습니다.
        </p>
      </header>
      <CreateRoomForm />
    </main>
  );
}
