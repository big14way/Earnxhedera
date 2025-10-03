import { useAccount, useContractRead, useContractWrite, useWaitForTransaction, useNetwork } from 'wagmi';

export const useWagmiHooks = () => {
  const account = useAccount();
  const network = useNetwork();
  const { isConnected, address } = account;
  const chainId = network?.chain?.id;

  const useReadContract = (params: any) => {
    const { data, error, isLoading } = useContractRead({
      ...params,
      enabled: true,
    });
    return { data, error, isLoading };
  };

  const useWriteContractWithWait = (params?: any) => {
    const {
      data: hash,
      write,
      writeAsync,
      isLoading: writeLoading,
      error: writeError,
      status,
      isSuccess: writeSuccess,
    } = useContractWrite((params ?? {}) as any);
    const { 
      data: receipt,
      isLoading: waitLoading,
      isSuccess: waitSuccess,
      error: waitError
    } = useWaitForTransaction({
      hash: hash as any,
    });

    return {
      writeContract: async (override?: any) => {
        if (writeAsync) {
          return await writeAsync(override as any);
        }
        return write ? write(override as any) : undefined;
      },
      data: hash,
      isPending: writeLoading || waitLoading,
      error: writeError || waitError,
      status: status ?? (writeLoading || waitLoading ? 'loading' : writeSuccess || waitSuccess ? 'success' : 'idle'),
      isSuccess: Boolean(writeSuccess && waitSuccess)
    };
  };

  return {
    useAccount: () => ({ address, isConnected, chainId }),
    useReadContract,
    useWriteContract: useWriteContractWithWait,
    useWaitForTransactionReceipt: useWaitForTransaction
  };
};

export default useWagmiHooks;