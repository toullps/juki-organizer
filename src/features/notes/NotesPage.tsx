import { NotebookPen } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { NotesBoard } from '@/components/notes/NotesBoard';

export default function NotesPage() {
  return (
    <div className="anim-in">
      <PageHeader title="Notas e organização" icon={NotebookPen} subtitle="Caixa de entrada para ideias, listas, links e informações importantes." />
      <NotesBoard />
    </div>
  );
}
