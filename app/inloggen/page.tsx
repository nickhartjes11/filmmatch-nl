import { redirect } from 'next/navigation';

// Deelbare link naar het inlogscherm. De app zelf draait op '/', dus we sturen door
// met ?open=login, waarna het inlogscherm direct opent.
export default function InloggenPage() {
  redirect('/?open=login');
}
