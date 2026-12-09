import Link from "next/link";

export default function RoomNotFound() {
  return (
    <div className="flex flex-col items-start gap-4 py-12">
      <h1 className="text-2xl font-bold">존재하지 않는 방입니다</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        링크가 잘못되었거나 없는 방입니다. 링크를 다시 확인해 주세요.
      </p>
      <Link href="/" className="font-semibold underline underline-offset-4">
        메인으로 가서 새 방 만들기
      </Link>
    </div>
  );
}
