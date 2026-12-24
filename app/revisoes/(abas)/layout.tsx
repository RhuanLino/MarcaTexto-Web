import { ReviewTabs } from '@/components/ReviewTabs';

/* Tópicos e Flashcards dividem a tela Revisões. O estudo dos cartões fica fora deste
   grupo de rotas, porque ocupa a tela inteira no celular. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><ReviewTabs />{children}</>;
}
