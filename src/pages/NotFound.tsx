import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Copy } from "@/components/siteCopy/Copy";
import { SiteCopyPage } from "@/components/siteCopy/SiteCopyPage";
import { NOT_FOUND_COPY } from "@/content/copy/not-found";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <SiteCopyPage page={NOT_FOUND_COPY}>
      <div className="flex min-h-screen items-center justify-center bg-muted">
        <div className="text-center">
          <Copy k="heading" as="h1" className="mb-4 text-4xl font-bold" />
          <Copy k="message" as="p" className="mb-4 text-xl text-muted-foreground" />
          <a href="/" className="text-primary underline hover:text-primary/90">
            Return to Home
          </a>
        </div>
      </div>
    </SiteCopyPage>
  );
};

export default NotFound;
