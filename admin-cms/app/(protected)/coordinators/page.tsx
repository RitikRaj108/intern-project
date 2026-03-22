import { redirect } from 'next/navigation';

export default function CoordinatorsRedirectPage() {
  redirect('/manage/coordinators');
}
