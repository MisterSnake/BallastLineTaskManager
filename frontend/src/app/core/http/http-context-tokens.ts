import { HttpContextToken } from '@angular/common/http';

/** Set on a request whose view handles its own errors, so they are not shown in the global error display. */
export const SKIP_GLOBAL_ERROR = new HttpContextToken<boolean>(() => false);
