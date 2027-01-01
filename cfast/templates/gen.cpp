// Prints one random input. cfast stress runs it with a new seed every time.
// Keep the numbers small: small failing cases are easier to understand.
#include <bits/stdc++.h>
using namespace std;

mt19937_64 rng;

// A random whole number from low to high, including both.
long long pick(long long low, long long high) {
    return uniform_int_distribution<long long>(low, high)(rng);
}

int main(int argc, char** argv) {
    rng.seed(argc > 1 ? atoll(argv[1]) : 1);

#error "Print one input for your problem, then delete this line."

    int n = pick(1, 6);
    cout << 1 << '\n' << n << '\n';
    for (int i = 0; i < n; i++) cout << pick(1, 10) << " \n"[i + 1 == n];
}
