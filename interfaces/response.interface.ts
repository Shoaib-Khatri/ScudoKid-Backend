/**
 * Standardized Response Metadata Interface
 */
export interface IResponseMeta {
    status: number;
    message: string;
}

/**
 * Standardized API Response Body Payload Interface
 */
export interface IStandardResponseBody<T = any> {
    meta: IResponseMeta;
    data?: T;
}
