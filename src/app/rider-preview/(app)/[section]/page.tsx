import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import RiderSection from '@/rider/app/RiderSection';
import { PageSkeleton } from '@/rider/app/AppShell';
import { sections } from '@/rider/app/routes';

export const dynamicParams = false;
export const generateStaticParams = () => sections.map(({ slug }) => ({ section: slug }));

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const page = sections.find(item => item.slug === section);
  return { title: page ? page.label + ' · Motiva' : 'Motiva' };
}

export default async function RiderPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const page = sections.find(item => item.slug === section);
  if (!page) notFound();
  return <Suspense fallback={<PageSkeleton />}><RiderSection section={page.slug} /></Suspense>;
}
