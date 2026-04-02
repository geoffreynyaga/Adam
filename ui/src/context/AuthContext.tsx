import { createContext, useContext } from 'react';

export const AuthContext = createContext<boolean>(false);

export const useAuth = () => useContext(AuthContext);
