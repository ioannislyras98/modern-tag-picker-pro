import * as React from "react";

export function useDebouncedValue<T>(value: T, delayMilliseconds: number): T {
    const [debouncedValue, setDebouncedValue] = React.useState(value);

    React.useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedValue(value);
        }, Math.max(0, delayMilliseconds));

        return () => {
            window.clearTimeout(timer);
        };
    }, [delayMilliseconds, value]);

    return debouncedValue;
}
