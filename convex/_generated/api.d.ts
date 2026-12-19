/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as companies from "../companies.js";
import type * as companySettings from "../companySettings.js";
import type * as dashboard from "../dashboard.js";
import type * as employeeImport from "../employeeImport.js";
import type * as holidays from "../holidays.js";
import type * as http from "../http.js";
import type * as imports from "../imports.js";
import type * as indonesiaTax from "../indonesiaTax.js";
import type * as leave from "../leave.js";
import type * as leaveEngine from "../leaveEngine.js";
import type * as lib from "../lib.js";
import type * as masters from "../masters.js";
import type * as overtime from "../overtime.js";
import type * as payroll from "../payroll.js";
import type * as payslips from "../payslips.js";
import type * as shiftEngine from "../shiftEngine.js";
import type * as shifts from "../shifts.js";
import type * as taxHistory from "../taxHistory.js";
import type * as transactions from "../transactions.js";
import type * as users from "../users.js";
import type * as validation from "../validation.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  companies: typeof companies;
  companySettings: typeof companySettings;
  dashboard: typeof dashboard;
  employeeImport: typeof employeeImport;
  holidays: typeof holidays;
  http: typeof http;
  imports: typeof imports;
  indonesiaTax: typeof indonesiaTax;
  leave: typeof leave;
  leaveEngine: typeof leaveEngine;
  lib: typeof lib;
  masters: typeof masters;
  overtime: typeof overtime;
  payroll: typeof payroll;
  payslips: typeof payslips;
  shiftEngine: typeof shiftEngine;
  shifts: typeof shifts;
  taxHistory: typeof taxHistory;
  transactions: typeof transactions;
  users: typeof users;
  validation: typeof validation;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
