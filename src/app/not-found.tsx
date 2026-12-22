import type { Metadata } from "next";
import WebsiteLayout from "./(website)/layout";
import NotFoundContent from "./(website)/not-found";

export const metadata: Metadata = { title: "Page not found" };

/** For addresses no route matches (and those the proxy sends here): the website's own frame around the message. */
export default function NotFound() {
  return (
    <WebsiteLayout params={Promise.resolve({})}>
      <NotFoundContent />
    </WebsiteLayout>
  );
}
