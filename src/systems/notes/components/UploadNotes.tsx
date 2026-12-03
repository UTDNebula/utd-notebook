import NoteAddOutlinedIcon from '@mui/icons-material/NoteAddOutlined';
import Link from 'next/link';

export default function UploadNotes({ query }: { query: string }) {
  return (
    <Link
      href={`/notes/create?q=${encodeURIComponent(query)}`}
      className="flex h-9 w-fit items-center gap-[5px] rounded-full border border-white bg-[#7C60BF] px-2.5 text-[11px] leading-none font-semibold text-white shadow-[0_3.59px_3.59px_rgba(0,0,0,0.25)]"
    >
      <NoteAddOutlinedIcon sx={{ fontSize: 16 }} />
      Upload Notes
    </Link>
  );
}
