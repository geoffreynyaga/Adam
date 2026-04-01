import React, {createContext, useContext} from "react";

import RoutesApp from "./routes";

let djangoAuth = {djangoAuthenticated: window.djangoAuthenticated || "false"}; //  this comes from the django html template inside the script tag


// console.log(djangoAuth, "djangoAuth in App.tsx");

let isAuthenticated: boolean =
    djangoAuth["djangoAuthenticated"] === "true" ? true : false;

// Create a contexts
const AuthContext = createContext<boolean>(false);



// Create a provider component
function AuthProvider({children}) {
    return (
        <AuthContext.Provider value={isAuthenticated}>{children}</AuthContext.Provider>
    );
}


// Custom hook to use the AuthContext
export const useAuth = () => useContext(AuthContext);

function App() {

    return (
        <div className="flex flex-col items-center justify-start w-full min-h-screen">
                <AuthProvider>
                        <RoutesApp />
                </AuthProvider>
        </div>
    );
}

export default App;
