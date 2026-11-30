import { redirect } from 'next/navigation';

// Deelbare link naar de registratie. De app zelf draait op '/', dus we sturen door
// met ?open=register, waarna de registratie direct opent.
export default function AanmeldenPage() {
  redirect('/?open=register');
}
