import "server-only";
import type { CrudLike } from "@/server/http/crud-routes";
import { mediaService } from "@/server/services/resources";
import { pagesService } from "@/server/services/pages";

export const pagesCrud = () => pagesService as unknown as CrudLike;
export const mediaCrud = () => mediaService as unknown as CrudLike;
