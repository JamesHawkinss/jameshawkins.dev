---
title: cilium's egress gateway and pods that come back too fast
description: fixing stale egress gateway endpoints when a pod is recreated with the same name
---

cilium's egress gateway sends selected pods' traffic out of the cluster through a fixed ip. on large kubernetes clusters, with thousands of pods coming and going, the egress gateway on some nodes can keep hold of pods that no longer exist. those orphaned entries stay put until the cilium agent restarts, and any pod that relies on the egress gateway and lands on one sees its internet traffic break: connections fail intermittently, or egress to the internet stops altogether.

## what was going on

the egress gateway manager in the cilium agent keeps its own table of endpoints, keyed by each CiliumEndpoint's uid. it fills that table from a stream of upsert and delete events.

those events are keyed by namespace/name. when a pod is deleted and recreated under the same name (a statefulset pod, for example) before the agent gets round to processing that key, the event layer folds both changes into a single upsert for the new uid. the delete for the old uid never arrives.

the manager adds the new endpoint and keeps the old one. the old pod's ip stays in the egress gateway policy map with nothing left to remove it. a pod that later uses that ip and needs the egress gateway inherits the orphaned entry, which is where the intermittent failures and total loss of internet egress come from.

## the fix

the patch to `pkg/egressgateway/manager.go` has two parts.

**a name index.** the manager now records which uid it holds for each namespace/name. when an upsert arrives with a new uid for a name it already knows, it evicts the old uid first:

```go
func (manager *Manager) evictReplacedEndpoint(logger *logrus.Entry, endpoint *k8sTypes.CiliumEndpoint) {
	key := resource.NewKey(endpoint)
	oldID, ok := manager.epUIDsByName[key]
	if !ok || oldID == endpoint.UID {
		return
	}

	delete(manager.epDataStore, oldID)
	delete(manager.epUIDsByName, key)
	// ...trigger a reconciliation
}
```

the eviction runs before any early return in `addEndpoint`, so a replacement that's missing its identity still clears out the old entry. a late delete for the old uid only clears the index if the index still points at that uid, so it can't unindex the replacement.

**a periodic resync.** every five minutes the manager compares its table against the CiliumEndpoint store and drops any uid the store no longer has. a new agent flag, `--egress-gateway-endpoint-resync-interval`, sets the interval, and 0 turns it off.

the name index fixes the race itself. the resync cleans up after any other delete that goes missing, so a stale endpoint can't outlive the next tick.

both parts come with tests that recreate the race: delete and recreate an endpoint under the same name, deliver only the upsert, and check the old uid is gone.

